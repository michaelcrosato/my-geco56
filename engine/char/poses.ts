// Moves nobody recorded, written as poses: sliding down a wall, standing on a rail, crashing down, and for toys hanging from edges and
// lines. A pose says in the space of the body (+Z ahead, +X its left, metres of the model) how trunk and head are turned and where
// hands and feet are; the joints between follow, so one pose fits long and short limbs. A move is such a pose for every moment of it.
import { Euler, Quaternion, Vector3 } from 'three'
import { clamp } from '../core/math'
import type { Baked, Rig } from './anim'

type V3 = [number, number, number]
/** Turns are [forward, to its left, to its right side], all against the resting body. */
interface Stance { hips?: V3; body?: V3; chest?: V3; head?: V3; /** Hands: from the shoulder, 1 is a stretched arm; with a fourth number they are places. */ L: number[]; R: number[]; /** Ankles, above their height when standing. */ l: V3; r: V3; /** Turn of the feet. */ fl?: V3; fr?: V3; /** Where elbows and knees point. */ eL?: V3; eR?: V3; kl?: V3; kr?: V3 }
/** Measures of a body: height of hips and shoulders, half the width of the shoulders, length of an arm, distance of a wall it leans on. */
interface Build { hip: number; sh: number; wide: number; arm: number; wall: number }
interface Def { dur: number; loop?: boolean; face?: string; at(b: Build, u: number): Stance }
const TAU = Math.PI * 2, wave = (u: number, n = 1, p = 0) => Math.sin((u * n + p) * TAU)
const MADE: Record<string, Def> = {
  wall_slide: { dur: 1.2, loop: true, face: 'effort', at: (b, u) => ({
    hips: [0, -0.04 * b.hip + 0.01 * wave(u, 2), -0.12 * b.wall], body: [-0.1, 0.18, 0], chest: [-0.02, 0.34, 0.05 * wave(u)], head: [0.42, 0.75, 0],
    L: [b.wide * 0.7, b.sh + b.arm * 0.66 + 0.012 * wave(u, 3), b.wall * 0.94, 1], R: [-b.wide * 1.3, b.sh - b.arm * 0.12 + 0.012 * wave(u, 3, 0.4), b.wall * 0.94, 1], eL: [1, -0.3, -0.4], eR: [-1, -0.6, -0.3],
    l: [b.wide * 0.55, b.hip * 0.42, b.wall * 0.5], r: [-b.wide * 0.6, b.hip * 0.08, b.wall * 0.42], fl: [-0.95, 0, 0], fr: [-0.8, 0, 0], kl: [0.7, 0.3, 1], kr: [-0.5, 0, 1],
  }) },
  // One arm held before the belly, and the other hand goes round it with a strip of cloth; then it is pulled tight.
  bind: { dur: 1.9, face: 'effort', at: (b, u) => {
    const k = Math.min(1, u / 0.17, (1 - u) / 0.16), a = Math.min(1, Math.max(0, (u - 0.17) / 0.6)) * 4 * TAU, pull = u > 0.77 ? Math.sin(Math.min(1, (u - 0.77) / 0.1) * Math.PI) : 0, mix = (x: number, y: number) => x + (y - x) * k * k * (3 - 2 * k)
    return { chest: [mix(0, 0.1), 0, 0], head: [mix(0, 0.45), mix(0, 0.12), 0], L: [mix(0.12, -0.12), mix(-0.95, -0.5), mix(0.12, 0.62)], eL: [1, -0.5, -0.2], R: [mix(-0.12, 0.22 - 0.35 * pull), mix(-0.95, -0.46 + 0.15 * Math.cos(a)), mix(0.12, 0.6 + 0.15 * Math.sin(a))], eR: [-1, -0.5, -0.1], l: [0.6 * b.wide, 0, 0], r: [-0.6 * b.wide, 0, 0] }
  } },
  rail_stand: { dur: 1.6, loop: true, at: (b, u) => ({
    hips: [0.05 * b.hip * wave(u), (-0.2 + 0.02 * wave(u, 2)) * b.hip, 0], body: [0.12, 1.05, 0.05 * wave(u)], chest: [0.2, 0.75, 0.1 * wave(u, 1, 0.1)], head: [0.05, 0.1, 0],
    R: [-0.35, 0.12 + 0.16 * wave(u, 1, 0.1), 0.86], L: [0.4, 0.3 - 0.16 * wave(u, 1, 0.1), -0.8], eL: [0, -1, -0.2], eR: [0, -1, 0.2],
    r: [0, 0, b.hip * 0.46], l: [0, 0, -b.hip * 0.42], fr: [0, 0.75, 0], fl: [0, 1.35, 0], kr: [0.6, 0, 1], kl: [1, 0, -0.35],
  }) },
  pound_tuck: { dur: 0.4, loop: true, at: (b) => ({
    hips: [0, 0.12 * b.hip, 0], body: [0.35, 0, 0], chest: [0.8, 0, 0], head: [0.9, 0, 0], L: [0.05, -0.55, 0.6], R: [-0.05, -0.55, 0.6], eL: [1, 0, -0.2], eR: [-1, 0, -0.2],
    l: [b.wide * 0.5, b.hip * 0.52, b.hip * 0.2], r: [-b.wide * 0.5, b.hip * 0.52, b.hip * 0.2], fl: [0.5, 0, 0], fr: [0.5, 0, 0],
  }) },
  pound: { dur: 0.5, loop: true, face: 'rage', at: (b, u) => ({
    body: [0.08, 0, 0], chest: [0.3, 0.12, 0], head: [0.6, 0, 0], L: [0.5, 0.78 + 0.05 * wave(u, 3), -0.3], R: [-0.5, 0.78 + 0.05 * wave(u, 3, 0.5), -0.3], eL: [1, 0, -0.6], eR: [-1, 0, -0.6],
    l: [b.wide * 0.55, b.hip * 0.36, b.hip * 0.3], r: [-b.wide * 0.45, -b.hip * 0.02, 0.02 * b.hip], fl: [0.25, 0, 0], fr: [0.1, 0, 0],
  }) },
  pound_land: { dur: 0.42, face: 'rage', at: (b, u) => { const k = 1 - 0.55 * u * u; return {
    hips: [0, -0.5 * b.hip * k, -0.06 * b.hip], body: [0.45 * k, 0, 0], chest: [0.85 * k, -0.25 * k, 0], head: [0.15, 0, 0], R: [-b.wide * 0.9, 0.04 + (b.sh - b.arm) * (1 - k), b.hip * 0.42, 1], L: [0.72, 0.25, -0.5], eL: [0, -1, -0.5], eR: [-1, 0.3, -0.4],
    l: [b.wide * 0.85, 0, b.hip * 0.32], r: [-b.wide * 0.8, 0.05, -b.hip * 0.34], fr: [0.5 * k, 0, 0], kl: [0.5, 0, 1], kr: [-0.7, 0, 1] } } },
  ledge_hang: { dur: 2.4, loop: true, at: (b, u) => ({
    hips: [0.03 * b.hip * wave(u), 0, -0.1 * b.wall], body: [-0.08, 0, 0.05 * wave(u)], chest: [0, 0, 0.03 * wave(u)], head: [-0.3, 0, 0], L: [b.wide * 1.35, b.sh + b.arm * 0.9, b.wall * 0.95, 1], R: [-b.wide * 1.35, b.sh + b.arm * 0.9, b.wall * 0.95, 1], eL: [1, -0.2, 0], eR: [-1, -0.2, 0],
    l: [b.wide * 0.5, b.hip * 0.1, b.wall * (0.1 + 0.12 * wave(u, 1, 0.15))], r: [-b.wide * 0.5, 0, b.wall * (-0.05 - 0.12 * wave(u, 1, 0.1))], fl: [0.6, 0, 0], fr: [0.7, 0, 0],
  }) },
  rope_hang: { dur: 1.8, loop: true, at: (b, u) => ({
    hips: [0, 0, 0.06 * b.hip * wave(u)], body: [0.12 + 0.05 * wave(u), 0, 0], chest: [0, 0, 0], head: [-0.05, 0, 0], L: [b.wide * 0.9, b.sh + b.arm * 0.95, 0.05 * b.arm, 1], R: [-b.wide * 0.9, b.sh + b.arm * 0.95, -0.05 * b.arm, 1], eL: [1, 0, 0], eR: [-1, 0, 0],
    l: [b.wide * 0.5, b.hip * 0.16, b.hip * (-0.2 + 0.1 * wave(u, 1, 0.2))], r: [-b.wide * 0.5, b.hip * 0.05, b.hip * (-0.08 + 0.12 * wave(u, 1, 0.3))], fl: [0.6, 0, 0], fr: [0.6, 0, 0],
  }) },
  // On the rope of a hook: one arm after it, the other and the legs trail.
  hook_fly: { dur: 0.9, loop: true, face: 'effort', at: (b, u) => ({
    hips: [0, 0.02 * b.hip * wave(u, 2), 0], body: [0.62, 0.1, 0.04 * wave(u)], chest: [0.36, 0.42, 0], head: [-0.12, 0.05, 0], R: [-0.1, 0.8, 0.62], L: [0.42, -0.42 + 0.05 * wave(u, 2), -0.62], eR: [-1, 0, -0.3], eL: [1, 0.2, -0.4],
    l: [b.wide * 0.45, b.hip * (0.42 + 0.03 * wave(u, 2)), b.hip * -0.34], r: [-b.wide * 0.4, b.hip * (0.16 + 0.03 * wave(u, 2, 0.4)), b.hip * -0.72], fl: [1.1, 0, 0], fr: [1.2, 0, 0], kl: [0.4, 0, 1], kr: [-0.2, 0, 1],
  }) },
  // Hangs by both hands and lets the legs go with the swing.
  swing_hang: { dur: 1.7, loop: true, at: (b, u) => ({
    hips: [0, 0, 0.05 * b.hip * wave(u)], body: [0.06, 0.08, 0], chest: [0.02, 0.3, 0], head: [-0.1, 0, 0], R: [-b.wide * 0.18, b.sh + b.arm * 0.99, 0.06 * b.arm, 1], L: [b.wide * 0.22, b.sh + b.arm * 0.8, 0.1 * b.arm, 1], eR: [-1, 0, 0.2], eL: [1, 0, 0.3],
    l: [b.wide * 0.4, b.hip * 0.3, b.hip * (0.34 + 0.08 * wave(u, 1, 0.2))], r: [-b.wide * 0.4, b.hip * 0.08, b.hip * (0.12 + 0.1 * wave(u, 1, 0.3))], fl: [0.7, 0, 0], fr: [0.8, 0, 0],
  }) },
  // Both hands on a strap before its face: for those whose arms do not reach past their head.
  zip_hang: { dur: 1.6, loop: true, at: (b, u) => ({
    hips: [0, 0, 0.05 * b.hip * wave(u)], body: [0.3 + 0.06 * wave(u), 0, 0], chest: [0.08, 0, 0.05 * wave(u)], head: [-0.1, 0, 0], L: [b.wide * 0.16, b.sh + b.arm * 0.5, b.arm * 0.95, 1], R: [-b.wide * 0.16, b.sh + b.arm * 0.36, b.arm * 0.95, 1], eL: [1, -0.4, 0], eR: [-1, -0.4, 0],
    l: [b.wide * 0.5, b.hip * 0.2, b.hip * (-0.5 + 0.1 * wave(u, 1, 0.2))], r: [-b.wide * 0.5, b.hip * 0.06, b.hip * (-0.3 + 0.12 * wave(u, 1, 0.3))], fl: [0.7, 0, 0], fr: [0.7, 0, 0],
  }) },
}
const e = new Euler(), a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Quaternion(), turn = (t: V3 | undefined, out: Quaternion) => t ? out.setFromEuler(e.set(t[0], t[1], t[2], 'YXZ')) : out.identity()

/** The move of this name for a skeleton, or null when nobody wrote it or the skeleton is not a person's. */
export function madePose(rig: Rig, name: string): Baked | null {
  const def = MADE[name], old = rig.baked.get('made:' + name); if (!def || old) return old ?? null
  const B: Record<string, string> = rig.info?.bones ?? {}, at = (k: string) => rig.index.get(B[k]) ?? rig.bones[k] ?? -1, n = rig.names.length, need = ['hips', 'chest', 'head', ...['arm', 'forearm', 'hand', 'thigh', 'calf', 'foot'].flatMap((k) => [k + 'L', k + 'R'])], bone = Object.fromEntries(need.map((k) => [k, at(k)])); if (need.some((k) => bone[k] < 0)) return null
  // The resting body, joint by joint.
  const restQ: Quaternion[] = [], rest: Vector3[] = [], localQ = Array.from({ length: n }, (_, i) => new Quaternion().fromArray(rig.restQ, i * 4)), localP = Array.from({ length: n }, (_, i) => new Vector3().fromArray(rig.restP, i * 3))
  for (let i = 0; i < n; i++) { const p = rig.parent[i]; restQ.push(p < 0 ? rig.baseQ.clone().multiply(localQ[i]) : restQ[p].clone().multiply(localQ[i])); rest.push(p < 0 ? localP[i].clone().applyQuaternion(rig.baseQ).add(rig.baseP) : localP[i].clone().applyQuaternion(restQ[p]).add(rest[p])) }
  const far = (x: string, y: string) => rest[bone[x]].distanceTo(rest[bone[y]]), build: Build = { hip: rest[bone.hips].y, sh: rest[bone.armL].y, wide: Math.abs(rest[bone.armL].x), arm: far('armL', 'forearmL') + far('forearmL', 'handL'), wall: 0.19 * (rig.info?.tall ?? 1.8) }
  const spine: number[] = []; for (let i = rig.parent[bone.chest]; i >= 0 && i !== bone.hips; i = rig.parent[i]) spine.unshift(i); const neck = rig.parent[bone.head] !== bone.chest ? rig.parent[bone.head] : -1
  const frames = def.loop ? 25 : 14, Q = new Float32Array(frames * n * 4), P = new Float32Array(frames * 3), D = Array.from({ length: n }, () => new Quaternion()), pos = Array.from({ length: n }, () => new Vector3()), body = new Quaternion(), chest = new Quaternion(), head = new Quaternion()
  const limbs = [['armL', 'forearmL', 'handL', 'L', 'eL'], ['armR', 'forearmR', 'handR', 'R', 'eR'], ['thighL', 'calfL', 'footL', 'l', 'kl'], ['thighR', 'calfR', 'footR', 'r', 'kr']] as const
  for (let f = 0; f < frames; f++) {
    const s = def.at(build, f / (frames - 1)), set = new Set<number>(); turn(s.body, body); turn(s.chest ?? s.body, chest); turn(s.head ?? s.chest ?? s.body, head)
    for (let i = 0; i < n; i++) {
      const p = rig.parent[i]; if (p < 0) pos[i].copy(rest[i]); else pos[i].copy(rest[i]).sub(rest[p]).applyQuaternion(D[p]).add(pos[p]); if (!set.has(i)) p < 0 ? D[i].identity() : D[i].copy(D[p])
      const k = spine.indexOf(i); if (i === bone.hips) { D[i].copy(body); if (s.hips) pos[i].add(a.fromArray(s.hips)) } else if (k >= 0) D[i].slerpQuaternions(body, chest, (k + 1) / (spine.length + 1)); else if (i === bone.chest) D[i].copy(chest); else if (i === neck) D[i].slerpQuaternions(chest, head, 0.5); else if (i === bone.head) D[i].copy(head)
      else if (i === bone.footL && s.fl) turn(s.fl, D[i]); else if (i === bone.footR && s.fr) turn(s.fr, D[i])
      const m = limbs.find((l) => bone[l[0]] === i); if (!m) continue
      // Two bones that reach from here to a place, with the joint between them turned to one side.
      const j = bone[m[1]], z = bone[m[2]], leg = m[3] === 'l' || m[3] === 'r', L1 = rest[i].distanceTo(rest[j]), L2 = rest[j].distanceTo(rest[z]), v = s[m[3]] as number[], way = s[m[4]] ?? (leg ? [0, 0, 1] : [0, -1, -0.3])
      a.set(v[0], v[1], v[2]); if (leg) a.y += rest[z].y; else if (v.length < 4) a.multiplyScalar(L1 + L2).add(pos[i]); a.sub(pos[i]); const d = clamp(a.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.995); a.normalize()
      const cos = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1); b.fromArray(way as number[]); b.addScaledVector(a, -b.dot(a)).normalize(); const mid = b.multiplyScalar(Math.sqrt(1 - cos * cos) * L1).addScaledVector(a, cos * L1), end = a.multiplyScalar(d).sub(mid).normalize(); mid.normalize()
      D[i].copy(D[p]); c.copy(rest[j]).sub(rest[i]).normalize().applyQuaternion(D[i]); D[i].premultiply(q.setFromUnitVectors(c, mid)); D[j].copy(D[i]); c.copy(rest[z]).sub(rest[j]).normalize().applyQuaternion(D[j]); D[j].premultiply(q.setFromUnitVectors(c, end)); set.add(i); set.add(j)
    }
    for (let i = 0; i < n; i++) { const p = rig.parent[i]; q.copy(D[i]).multiply(restQ[i]); q.premultiply((p >= 0 ? new Quaternion().copy(D[p]).multiply(restQ[p]) : rig.baseQ.clone()).invert()); const o = (f * n + i) * 4; if (f && Q[o - n * 4] * q.x + Q[o - n * 4 + 1] * q.y + Q[o - n * 4 + 2] * q.z + Q[o - n * 4 + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(Q, o) }
    const h = bone.hips, p = rig.parent[h]; if (p < 0) a.copy(pos[h]).sub(rig.baseP).applyQuaternion(q.copy(rig.baseQ).invert()).toArray(P, f * 3); else a.copy(pos[h]).sub(pos[p]).applyQuaternion(q.copy(D[p]).multiply(restQ[p]).invert()).toArray(P, f * 3)
  }
  const made: Baked = { name: 'made:' + name, dur: def.dur, loop: !!def.loop, frames, q: Q, has: new Uint8Array(n).fill(1), p: [{ bone: bone.hips, data: P }], speed: 0, phase: 0, face: def.face }
  rig.baked.set(made.name, made); return made
}
