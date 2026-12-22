// Turns recordings into the engine's moves: trims, joins, closes loops, stands the body still, measures.
import path from 'node:path'
import fs from 'node:fs'
import { GAZE } from './moves-universal.mjs'
import { Quaternion, Vector3 } from 'three'
import { F, UNI, low } from './src.mjs'
import { Take, despike, join, readRig, readTake, resample, retarget, smoothSigns } from './rig.mjs'
import { groundSpeed, impact, track, median } from './measure.mjs'

const FPS = 30, HUMAN = F.m2m + 'human/', KA = F.kaykit + 'character-animations/KayKit_Character_Animations_1.1/Animations/gltf/'
export const undot = (n) => n.replace(/\.([lr])$/, '_$1')
export const TOY = await readRig(F.kaykit + 'adventurers/KayKit_Adventurers_2.0_FREE/Characters/gltf/Knight.glb', 'toy', { rename: undot }), TOY_LARGE = await readRig(F.kaykit + 'character-animations/KayKit_Character_Animations_1.1/Mannequin Character/characters/Mannequin_Large.glb', 'toy_large', { rename: undot })
const M2M = await readRig(HUMAN + 'skeleton.glb', 'm2m', { drop: /leaf/ }), SAME = Object.fromEntries(UNI.bones.map((b) => [b.name, b.name]))
export const FEET = ['ball_l', 'ball_r', 'foot_l', 'foot_r']
const SIDES = ['l', 'r']
/** Which bone of one family leads which bone of another. A pair with a number is a mix of two. */
export const TOY_TO_UNI = { pelvis: 'hips', spine_01: 'spine', spine_02: ['spine', 'chest', 0.5], spine_03: 'chest', neck_01: ['chest', 'head', 0.5], head: 'head', ...Object.fromEntries(SIDES.flatMap((s) => [[`upperarm_${s}`, `upperarm_${s}`], [`lowerarm_${s}`, `lowerarm_${s}`], [`hand_${s}`, `wrist_${s}`], [`thigh_${s}`, `upperleg_${s}`], [`calf_${s}`, `lowerleg_${s}`], [`foot_${s}`, `foot_${s}`], [`ball_${s}`, `toes_${s}`]])) }

const lerpQ = (d, i, q, r, k) => q.fromArray(d, i * 4).slerp(r, k)
export function closeLoop(t) { // adds the first frame after the last, for loops recorded without it
  const out = new Take(t.name, t.fps, t.n + 1, { loop: true }); for (const [b, i] of t.col) { const d = new Float32Array((t.n + 1) * 4); d.set(t.rot[i]); d.set(t.rot[i].subarray(0, 4), t.n * 4); out.addRot(b, smoothSigns(d)) } for (const [b, i] of t.tcol) { const d = new Float32Array((t.n + 1) * 3); d.set(t.pos[i]); d.set(t.pos[i].subarray(0, 3), t.n * 3); out.addPos(b, d) } return out
}
/** Makes a loop of a stretch of a move by fading its end into its beginning. */
export function blendLoop(t, seconds) {
  const w = Math.round(seconds * t.fps), n = t.n - w, out = new Take(t.name, t.fps, n, { loop: true }), q = new Quaternion(), r = new Quaternion()
  for (const [b, i] of t.col) { const s = t.rot[i], d = new Float32Array(n * 4); for (let f = 0; f < n; f++) { q.fromArray(s, (f + w) * 4); const k = (f - (n - 1 - w)) / w; if (k > 0) q.slerp(r.fromArray(s, Math.round(k * w) * 4), k); q.toArray(d, f * 4) } out.addRot(b, smoothSigns(d)) }
  for (const [b, i] of t.tcol) { const s = t.pos[i], d = new Float32Array(n * 3); for (let f = 0; f < n; f++) { const k = Math.max(0, (f - (n - 1 - w)) / w), e = Math.round(k * w); for (let c = 0; c < 3; c++) d[f * 3 + c] = s[(f + w) * 3 + c] * (1 - k) + s[e * 3 + c] * k } out.addPos(b, d) } return out
}
/** World-space editing of one move: get and set world rotations, bend arms to a place. */
export class Poser {
  constructor(take, rig) { this.t = take; this.rig = rig; this.pose = {} }
  frame(f) { this.f = f; this.rig.pose(this.t, f, this.pose); return this }
  q(b) { return this.pose.wq[this.rig.index.get(b)] } p(b) { return this.pose.wp[this.rig.index.get(b)] }
  /** Sets a bone's world rotation and refreshes everything below it. */
  set(b, wq) { const i = this.rig.index.get(b), bone = this.rig.bones[i], l = wq.clone(); if (bone.pi >= 0) l.premultiply(this.pose.wq[bone.pi].clone().invert()); l.normalize().toArray(this.t.rot[this.t.col.get(b)], this.f * 4); this.rig.pose(this.t, this.f, this.pose); return this }
  turn(b, axis, angle) { return this.set(b, new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), angle).multiply(this.q(b))) }
  /** Two-bone reach: puts the wrist at a place, elbow towards the pole. */
  reach(side, to, pole, k = 1) {
    const [u, l, h] = [`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`], a = this.p(u).clone(), b = this.p(l).clone(), c = this.p(h).clone(), target = c.clone().lerp(to, k), l1 = a.distanceTo(b), l2 = b.distanceTo(c), d = target.clone().sub(a), len = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d.length())); d.normalize()
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h1 = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pd = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d))).normalize(), elbow = a.clone().addScaledVector(d, x).addScaledVector(pd, h1), hand = a.clone().addScaledVector(d, len), hq = this.q(h).clone()
    this.set(u, new Quaternion().setFromUnitVectors(b.sub(a).normalize(), elbow.clone().sub(a).normalize()).multiply(this.q(u))); const b2 = this.p(l), c2 = this.p(h); this.set(l, new Quaternion().setFromUnitVectors(c2.clone().sub(b2).normalize(), hand.sub(b2).normalize()).multiply(this.q(l))); return this.set(h, hq)
  }
}
async function raw(src, clip) {
  if (src === 'a' || src === 'b') { const f = src === 'a' ? F.ual1 : F.ual2; return readTake(f, clip, UNI, { rename: low, fps: FPS }) }
  if (src === 'm') return retarget(await readTake(`${HUMAN}animations/${clip}.glb`, undefined, M2M, { fps: FPS }), M2M, UNI, { map: SAME, hips: ['pelvis', 'pelvis'] })
  if (src === 'k') return toyToUni(await toyTake(clip))
  throw new Error('no source ' + src)
}
/** The same move from the file with root motion: only where the body goes. */
async function rootPath(src, clip) {
  const get = async (file, name) => { const rig = src === 'm' ? M2M : UNI, t = await readTake(file, name, rig, { rename: src === 'm' ? undefined : low, fps: FPS, travel: ['root'] }); return t.pos[t.tcol.get('root')] }
  if (src === 'a') return get(F.ual1rm, clip); if (src === 'b') return get(F.ual2rm, clip); const f = `${HUMAN}animations/${clip}-rm.glb`; return fs.existsSync(f) ? get(f) : null
}
let toyFiles
/** A KayKit move by name, from the medium set. */
export async function toyTake(clip, size = 'Medium') {
  if (!toyFiles) { toyFiles = { Medium: new Map(), Large: new Map() }; const { readDoc } = await import('./rig.mjs'); for (const s of ['Medium', 'Large']) for (const f of fs.readdirSync(`${KA}Rig_${s}`)) for (const a of (await readDoc(`${KA}Rig_${s}/${f}`)).getRoot().listAnimations()) if (!toyFiles[s].has(a.getName())) toyFiles[s].set(a.getName(), `${KA}Rig_${s}/${f}`) }
  const f = toyFiles[size].get(clip); if (!f) throw new Error(`KayKit ${size} has no ${clip}: ${[...toyFiles[size].keys()].join(' ')}`); const rig = size === 'Medium' ? TOY_NO_SLOTS(f) : TOY_LARGE; return readTake(f, clip, await rig, { rename: undot, fps: FPS, name: clip })
}
const TOY_NO_SLOTS = async () => TOY
export const toyClips = async (size) => { await toyTake(size === 'Large' ? 'Idle_A' : 'Idle_A', size); return [...toyFiles[size].keys()] }
export const toyToUni = (t) => armsIn(retarget(t, TOY, UNI, { map: TOY_TO_UNI, hips: ['pelvis', 'hips'], scale: 0.932 / 0.519 }), 0.32)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Toy bodies are wide, so their arms hang far out: brings hanging arms closer to the body. */
function armsIn(t, angle) { const po = new Poser(t, UNI); for (let f = 0; f < t.n; f++) { po.frame(f); const fwd = V(0, 0, 1).applyQuaternion(po.q('spine_03').clone().multiply(UNI.bone('spine_03').wq.clone().invert())); for (const s of SIDES) { const d = po.p('lowerarm_' + s).clone().sub(po.p('upperarm_' + s)).normalize(), k = smooth(0.25, 0.85, -d.y); if (k > 0) po.turn('upperarm_' + s, fwd.toArray(), (s === 'l' ? -1 : 1) * angle * k) } } return smoothAll(t) }
const smoothAll = (t) => { for (const d of t.rot) smoothSigns(d); return t }
/** Turns the way the legs go by an angle while chest and head keep looking ahead. */
export function steer(t, angle) {
  const po = new Poser(t, UNI), pi = t.tcol.get('pelvis'), root = UNI.bone('root').wq, axis = V(0, 1, 0), local = axis.clone().applyQuaternion(root.clone().invert()), q = new Quaternion().setFromAxisAngle(local, angle), v = V(0, 0, 0)
  for (let f = 0; f < t.n; f++) { po.frame(f); const sp = ['spine_01', 'spine_02', 'spine_03'].map((b) => po.q(b).clone()); v.fromArray(t.pos[pi], f * 3).applyQuaternion(q).toArray(t.pos[pi], f * 3); po.turn('pelvis', [0, 1, 0], angle); ['spine_01', 'spine_02', 'spine_03'].forEach((b, i) => po.set(b, new Quaternion().setFromAxisAngle(axis, angle * [0.6, 0.25, 0][i]).multiply(sp[i]))) } return smoothAll(t)
}
/** Smaller strides at the same pace: every bone moves less around its own average. */
export function soften(t, k, only = /./) { const q = new Quaternion(), m = new Quaternion(); for (const [b, i] of t.col) if (only.test(b)) { const d = t.rot[i]; let x = [0, 0, 0, 0]; for (let f = 0; f < t.n; f++) for (let c = 0; c < 4; c++) x[c] += d[f * 4 + c]; m.fromArray(x).normalize(); for (let f = 0; f < t.n; f++) { q.fromArray(d, f * 4); q.copy(m.clone().slerp(q, k)).toArray(d, f * 4) } } for (const d of t.pos) for (let c = 0; c < 3; c++) { let a = 0; for (let f = 0; f < t.n; f++) a += d[f * 3 + c] / t.n; for (let f = 0; f < t.n; f++) d[f * 3 + c] = a + (d[f * 3 + c] - a) * k } return t }
/** Left becomes right. */
export function mirror(t) {
  const out = t.clone(), pose = {}, wq = UNI.bones.map(() => new Quaternion()), other = (n) => n.replace(/_([lr])$/, (_, s) => '_' + (s === 'l' ? 'r' : 'l')), q = new Quaternion(), p = V(0, 0, 0)
  for (let f = 0; f < t.n; f++) { UNI.pose(t, f, pose); UNI.bones.forEach((b, i) => { const j = UNI.index.get(other(b.name)), d = pose.wq[j].clone().multiply(UNI.bones[j].wq.clone().invert()); wq[i].set(d.x, -d.y, -d.z, d.w).multiply(b.wq); q.copy(wq[i]); if (b.pi >= 0) q.premultiply(wq[b.pi].clone().invert()); q.toArray(out.rot[out.col.get(b.name)], f * 4) }); const i = UNI.index.get('pelvis'), root = UNI.bone('root'); p.copy(pose.wp[i]); p.x = -p.x; p.applyQuaternion(root.wq.clone().invert()).toArray(out.pos[out.tcol.get('pelvis')], f * 3) } return smoothAll(out)
}
/** Archery: the arrow exactly ahead at the height of the mouth, bow arm straight, string at the cheek. when(t) says how much. */
function archer(t, when, pull = 0.6) {
  const po = new Poser(t, UNI); for (let f = 0; f < t.n; f++) { const k = when(f / FPS); if (k <= 0) continue; po.frame(f); const hq = po.q('head').clone(), nq = po.q('neck_01').clone(), a = -0.5 * k; { const pi = t.tcol.get('pelvis'), q = new Quaternion().setFromAxisAngle(V(0, 1, 0).applyQuaternion(UNI.bone('root').wq.clone().invert()), a), v = V(0, 0, 0).fromArray(t.pos[pi], f * 3); v.applyQuaternion(q).toArray(t.pos[pi], f * 3); po.turn('pelvis', [0, 1, 0], a) }
    po.set('neck_01', new Quaternion().setFromAxisAngle(V(0, 1, 0), a * 0.4).multiply(nq)); po.set('head', hq); const h = po.p('head'), x = h.x - 0.055, y = h.y + 0.012, L = V(x, y, h.z + 0.09 + pull), R = V(x - 0.01, y, h.z + 0.075)
    const hands = [po.p('hand_l').clone(), po.p('hand_r').clone()]; po.reach('l', hands[0].lerp(L, k), V(0.6, -0.8, 0)); if (when.pull ? when.pull(f / FPS) > 0 : true) po.reach('r', hands[1].lerp(R, when.pull ? when.pull(f / FPS) : k), V(-0.8, 0.15, -0.6)); const aim = (s, palm, w) => { const b = 'hand_' + s, was = po.q(b).clone(); aimHand(po, s, V(0, 0, 1), palm); const to = po.q(b).clone(); po.set(b, was.slerp(to, w)) }; aim('l', V(-1, 0, 0), k); if (!when.pull || when.pull(f / FPS) > 0) aim('r', V(1, -0.25, 0), when.pull ? when.pull(f / FPS) : k) }
  fist(t, 'l', undefined, 0.92); fist(t, 'r', ['index', 'middle', 'ring', 'pinky'], 0.62); fist(t, 'r', ['thumb'], 0.8); return smoothAll(t)
}
/** Puts the supporting hand under the barrel of a long gun held in the right hand. */
function rifleHand(t, grip, when = () => 1) {
  const po = new Poser(t, UNI); for (let f = 0; f < t.n; f++) { const k = when(f / FPS); if (k <= 0) continue; po.frame(f); const g = po.q('hand_r').clone().multiply(UNI.bone('hand_r').wq.clone().invert()).multiply(grip), at = V(0, 0.005, 0.31).applyQuaternion(g).add(fistOf(po, 'r')), was = po.q('hand_l').clone(); aimHand(po, 'l', V(-0.8, -0.38, 0.35).applyQuaternion(g), V(-0.42, 0.88, -0.12).applyQuaternion(g)); const to = po.q('hand_l').clone().slerp(was, 1 - k); po.set('hand_l', to); const off = fistOf(po, 'l').sub(po.p('hand_l')); po.reach('l', at.sub(off), V(0.5, -1, 0.1), k) }
  fist(t, 'l', ['index', 'middle', 'ring', 'pinky'], 0.6); fist(t, 'l', ['thumb'], 0.3); return smoothAll(t)
}
/** Middle of the fist in the world. */
const fistOf = (po, s) => { const d = po.q('hand_' + s).clone().multiply(UNI.bone('hand_' + s).wq.clone().invert()); return V(0, -0.03, 0).applyQuaternion(d).addScaledVector(V(s === 'l' ? 1 : -1, 0, 0).applyQuaternion(d), 0.004).add(po.p('index_01_' + s).clone().add(po.p('pinky_01_' + s)).multiplyScalar(0.5)) }
/** Turn of the hand away from rest at a moment of a move. */
export const handTurn = (t, sec, b) => { const p = UNI.pose(t, Math.round(sec * FPS)), i = UNI.index.get(b); return p.wq[i].clone().multiply(UNI.bones[i].wq.clone().invert()) }

/** Fingers from another move, so carried-over moves do not have flat hands. */
export function borrowFingers(take, from, f = 0, sides = ['l', 'r']) { for (const s of sides) for (const [b, i] of take.col) if (new RegExp(`^(index|middle|ring|pinky|thumb)_.*_${s}$`).test(b)) { const src = from.rot[from.col.get(b)].subarray(f * 4, f * 4 + 4); for (let k = 0; k < take.n; k++) take.rot[i].set(src, k * 4) } return take }
/** Gentle breathing taken from the idle move, laid over a pose held still. */
async function breathe(pose, seconds) {
  const idle = await raw('a', 'Idle_Loop'), n = Math.round(seconds * FPS) + 1, t = new Take(pose.name, FPS, n, { loop: true }), src = resample(idle, n), q = new Quaternion(), r = new Quaternion(), b0 = new Quaternion()
  for (const [b, i] of pose.col) { const d = new Float32Array(n * 4), j = src.col.get(b), soft = /spine|neck|head|clavicle/.test(b); q.fromArray(pose.rot[i]); b0.fromArray(src.rot[j]).invert(); for (let f = 0; f < n; f++) { r.copy(q); if (soft) r.multiply(new Quaternion().slerp(b0.clone().multiply(new Quaternion().fromArray(src.rot[j], f * 4)), 0.8)); r.toArray(d, f * 4) } t.addRot(b, smoothSigns(d)) }
  for (const [b, i] of pose.tcol) { const d = new Float32Array(n * 3); for (let f = 0; f < n; f++) d.set(pose.pos[i].subarray(0, 3), f * 3); t.addPos(b, d) } return t
}
const V = (x, y, z) => new Vector3(x, y, z)
/** Moves nobody recorded, made from ones that were. */
const MAKE = {
  async point() {
    const idle = await raw('a', 'Idle_Loop'), arm = await raw('a', 'Spell_Simple_Enter'), finger = await raw('b', 'Yes'), t = resample(idle.cut(0, 30), 31); t.loop = false
    const side = /^(clavicle|upperarm|lowerarm|hand)_r$/, q = new Quaternion(), right = mirror(arm); for (const [b, i] of t.col) if (side.test(b)) { const s = right.rot[right.col.get(b)]; for (let f = 0; f < t.n; f++) { const x = Math.min(arm.n - 1, f * 1.1), j = Math.min(arm.n - 2, x | 0); lerpQ(s, j, q, new Quaternion().fromArray(s, j * 4 + 4), x - j).toArray(t.rot[i], f * 4) } }
    borrowFingers(t, finger, 0, ['r']); fist(t, 'r', ['middle', 'ring', 'pinky', 'thumb'], 1); return t
  },
  async think() {
    const t = await breathe(await raw('b', 'Idle_FoldArms_Loop'), 5), po = new Poser(t, UNI)
    for (let f = 0; f < t.n; f++) { const a = f / (t.n - 1) * Math.PI * 2; po.frame(f).turn('neck_01', [1, 0, 0], 0.1 + 0.03 * Math.sin(a)); po.turn('head', [0, 0, 1], 0.09 * Math.sin(a)); const chin = V(-0.012, -0.012, 0.118).applyQuaternion(po.q('head')).add(po.p('head')); po.reach('r', V(chin.x - 0.03, chin.y - 0.125, chin.z + 0.035), V(-0.5, -1, 0.35)); const up = V(0.35, 0.93, -0.12).normalize(), palm = V(0.25, 0.1, -1); aimHand(po, 'r', up, palm) } fist(t, 'r', ['middle', 'ring', 'pinky'], 0.8); fist(t, 'r', ['index'], 0.45); return t
  },
  async bow_aim() { return archer(toyToUni(await toyTake('Ranged_Bow_Aiming_Idle')), () => 1) },
  async bow_draw() { const w = (t) => smooth(0.15, 0.62, t); w.pull = (t) => smooth(0.55, 0.85, t); return archer(toyToUni((await toyTake('Ranged_Bow_Draw')).cut(3, 32)), w) },
  async bow_shoot() { const w = (t) => 1 - smooth(0.25, 0.75, t); w.pull = (t) => 1 - smooth(0, 0.07, t); return archer(toyToUni(await toyTake('Ranged_Bow_Release')), w) },
  async run_back() { const t = closeLoop(await raw('m', 'run-female')); for (const [w, l] of [[4, t.rot], [3, t.pos]]) for (const d of l) for (let a = 0, b = t.n - 1; a < b; a++, b--) for (let c = 0; c < w; c++) { const x = d[a * w + c]; d[a * w + c] = d[b * w + c]; d[b * w + c] = x } return t },
  async laugh() {
    const t = await breathe(await raw('a', 'Idle_Loop'), 2), po = new Poser(t, UNI)
    for (let f = 0; f < t.n; f++) { const s = f / FPS, a = s * Math.PI * 2, ha = Math.sin(a * 4) * (0.75 + 0.25 * Math.sin(a * 0.5)); po.frame(f).turn('spine_01', [1, 0, 0], -0.05 + 0.02 * ha); po.turn('spine_02', [1, 0, 0], -0.08 + 0.035 * ha); po.turn('spine_03', [1, 0, 0], -0.07 + 0.045 * ha); po.turn('clavicle_l', [0, 0, 1], 0.06 + 0.05 * ha); po.turn('clavicle_r', [0, 0, 1], -0.06 - 0.05 * ha); po.turn('head', [1, 0, 0], -0.16 + 0.05 * Math.sin(a * 4 - 0.8)); for (const [side, x] of [['r', -0.075], ['l', 0.075]]) { const belly = V(x, 0.03, 0.155).applyQuaternion(po.q('spine_01').clone().multiply(UNI.bone('spine_01').wq.clone().invert())).add(po.p('spine_01')); po.reach(side, belly, V(x * 9, -0.35, -0.55)); aimHand(po, side, V(-Math.sign(x), -0.12, 0.25), V(0, 0, -1)) } } return t
  },
}
/** Lifts or lowers the head evenly through a move, until the face looks so many degrees up on average. */
function gaze(t, want) {
  const po = new Poser(t, UNI), rest = UNI.bone('head').wq.clone().invert(), v = V(0, 0, 0), up = (f) => { po.frame(f); return Math.asin(Math.max(-1, Math.min(1, v.set(0, 0, 1).applyQuaternion(po.q('head').clone().multiply(rest)).y))) * 57.2958 }; let s = 0; for (let f = 0; f < t.n; f++) s += up(f) / t.n; const d = Math.max(-0.1, Math.min(0.62, (want - s) / 57.2958)); if (Math.abs(d) < 0.02) return t
  for (let f = 0; f < t.n; f++) { up(f); const a = [v.z, 0, -v.x], n = Math.hypot(a[0], a[2]); if (n < 0.2) continue; po.turn('neck_01', a, -d * 0.45); po.turn('head', a, -d * 0.55) } return t
}
/** Turns a hand so that the fingers point one way and the palm faces another. */
export function aimHand(po, side, fingers, palm) {
  const rest = UNI.bone(`hand_${side}`).wq, out = side === 'l' ? 1 : -1, z = fingers.clone().normalize(), y = palm.clone().addScaledVector(z, -palm.dot(z)).normalize(), x = new Vector3().crossVectors(y, z), rz = V(out, 0, 0), ry = V(0, -1, 0), rx = new Vector3().crossVectors(ry, rz)
  const M = (a, b, c) => { const m = new Matrix4().makeBasis(a, b, c); return new Quaternion().setFromRotationMatrix(m) }; po.set(`hand_${side}`, M(x, y, z).multiply(M(rx, ry, rz).invert()).multiply(rest))
}
import { Matrix4 } from 'three'
/** Curls fingers: 0 straight as at rest, 1 a tight fist. */
export function fist(t, side, fingers = ['index', 'middle', 'ring', 'pinky', 'thumb'], k = 1) {
  const out = side === 'l' ? 1 : -1; for (const n of fingers) for (let j = 1; j <= 3; j++) { const b = `${n}_0${j}_${side}`, bone = UNI.bone(b), par = UNI.bones[bone.pi], ax = (n === 'thumb' ? V(0.2, -0.75 * out, -0.6 * out) : V(0, 0, -out)).normalize().applyQuaternion(par.wq.clone().invert()), ang = n === 'thumb' ? [0.25, 0.45, 0.7][j - 1] : [1.25, 1.65, 1.1][j - 1], q = new Quaternion().setFromAxisAngle(ax, ang * k).multiply(bone.q), i = t.col.get(b); for (let f = 0; f < t.n; f++) q.toArray(t.rot[i], f * 4) } return t
}

let rifleGrip
const LAST = (t) => (t.n - 1) / t.fps
/** Builds one move of the universal set and everything the catalogue says about it. */
export async function buildMove([name, src, clip, o]) {
  const piece = async (s, c, p) => { // a trimmed, retimed recording with its path
    let t = p.make ? await MAKE[p.make]() : await raw(s, c), way = p.far && !p.make ? await rootPath(s, c) : null
    if (way) t.addPos('way', way.length === t.n * 3 ? way : fit(way, t.n)); if (p.close) t = closeLoop(t); if (p.soften) t = soften(t, p.soften); if (p.steer) t = steer(t, p.steer); if (p.mirror) t = mirror(t); if (p.cut) t = t.cut(p.cut[0] * FPS, Math.min(t.n - 1, p.cut[1] * FPS)); if (p.rate) t = t.speed(p.rate); return t
  }
  let t = await piece(src, clip, o); if (src === 'k' && !o.make) borrowFingers(t, await raw('a', 'Sword_Idle'))
  for (const more of [o.then, o.then2]) if (more) { const b = await piece(more[0], more[1], { ...more[2], far: o.far }); if (o.far && t.tcol.has('way') && b.tcol.has('way')) { const w = t.pos[t.tcol.get('way')], v = b.pos[b.tcol.get('way')], e = w.subarray(w.length - 3), d = [e[0] - v[0], e[1] - v[1], e[2] - v[2]]; for (let i = 0; i < v.length; i++) v[i] += d[i % 3] } t = join(t, b) }
  if (o.still) t = await breathe(t, o.still); if (o.rifle) { rifleGrip ??= handTurn(await raw('m', 'rifle-fire'), 0, 'hand_r').invert(); t = rifleHand(t, rifleGrip, typeof o.rifle === 'function' ? o.rifle : undefined) } if (o.blend) t = blendLoop(t, o.blend); { const g = GAZE.find(([re]) => re.test(name)); if (g) t = gaze(t, g[1]) } despike(t); t.name = name; t.loop = !!o.loop
  const m = { dur: +LAST(t).toFixed(3) }; if (o.loop) m.loop = true
  if (typeof o.go === 'number') m.speed = +(o.go * (o.rate ?? 1)).toFixed(2); else if (o.go === 'walk') { const [x, z] = groundSpeed(t, UNI, FEET); m.speed = +Math.hypot(x, z).toFixed(2) } else if (o.go === 'climb') { const P = track(t, UNI, ['hand_l', 'hand_r', 'foot_l', 'foot_r']), v = []; P.forEach((p) => { for (let f = 0; f < t.n - 1; f++) { const d = (p[f * 3 + 1] - p[f * 3 + 4]) * FPS; if (d > 0.08) v.push(d) } }); m.speed = +median(v).toFixed(2) } else if (o.go === 'crawl') { const [x, z] = groundSpeed(t, UNI, ['hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r']); m.speed = +Math.abs(z || x).toFixed(2) }
  const by = o.by === 'foot' ? strikingFoot(t) : o.by ?? (o.hit === 'thrust' ? strikingHand(t) : 'hand_r'), win = { from: o.from, to: o.to }
  if (typeof o.hit === 'number') m.hit = +(o.hit / (o.rate ?? 1)).toFixed(2); else if (o.hit === 'swing') m.hit = +impact(t, UNI, by, { tip: o.by ? [0, 0, 0] : gripTip(by), ...win }).toFixed(2); else if (o.hit === 'thrust') m.hit = +impact(t, UNI, by, { thrust: true, ...win }).toFixed(2)
  if (o.hit && by !== 'hand_r') m.by = by; if (o.next) m.next = o.next
  const wi = t.tcol.get('way'); if (wi !== undefined) { const w = t.pos[wi], end = [w[w.length - 3] - w[0], w[w.length - 2] - w[1], w[w.length - 1] - w[2]], ax = Math.abs(end[0]) > Math.abs(end[2]) ? 0 : 2; m.far = [+end[0].toFixed(2), +end[2].toFixed(2)]; if (Math.abs(end[1]) > 0.1) m.rise = +end[1].toFixed(2); if (Math.abs(end[ax]) > 0.05) m.path = Array.from({ length: 11 }, (_, i) => { const x = i / 10 * (t.n - 1), j = Math.min(t.n - 2, x | 0), k = x - j; return +(((w[j * 3 + ax] * (1 - k) + w[j * 3 + 3 + ax] * k) - w[ax]) / end[ax]).toFixed(2) }); else { delete m.far; delete m.path } t.tcol.delete('way') }
  if (o.hold) m.hold = true; if (o.face) m.face = o.face; if (o.tags) m.tags = o.tags; return { take: t, meta: m }
}
const fit = (w, n) => { const m = w.length / 3, d = new Float32Array(n * 3); for (let f = 0; f < n; f++) { const x = f / (n - 1) * (m - 1), j = Math.min(m - 2, x | 0), k = x - j; for (let c = 0; c < 3; c++) d[f * 3 + c] = w[j * 3 + c] * (1 - k) + w[j * 3 + 3 + c] * k } return d }
const strikingFoot = (t) => { const P = track(t, UNI, ['foot_l', 'foot_r']), top = P.map((p) => { let m = -9; for (let f = 0; f < t.n; f++) m = Math.max(m, p[f * 3 + 2] + p[f * 3 + 1]); return m }); return top[0] > top[1] ? 'foot_l' : 'foot_r' }
const strikingHand = (t) => { const P = track(t, UNI, ['hand_r', 'hand_l']), far = P.map((p) => { let m = -9; for (let f = 0; f < t.n; f++) m = Math.max(m, p[f * 3 + 2]); return m - p[2] }); return far[1] > far[0] + 0.05 ? 'hand_l' : 'hand_r' }
/** A point half a metre along the blade, in the hand bone's own axes. */
const gripTip = (b) => new Vector3(0, 0, 0.5).applyQuaternion(UNI.bone(b).wq.clone().invert()).toArray()
void path
