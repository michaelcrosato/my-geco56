// Living faces: blinking, looking about, talking and feelings on the universal
// rig, and the two painted eyes on those toys that have them. Bodies of a game's
// own (g.body) have a face of their own: flesh/mien.ts.
import { Bone, Box3, type BufferGeometry, Matrix4, Object3D, Quaternion, Skeleton, Vector3, type AnimationClip, type BufferAttribute, type SkinnedMesh } from 'three'
import type { Game } from '../game'
import { Mien } from './flesh/mien'
import { reskin } from './merge'
const BONES = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r'], q = new Quaternion()
const JAW = 3, wide = new Quaternion(), /** From which face a yawn takes the mouth and the lids. */ YAWNS = [[JAW, 'shout'], [2, 'asleep']] as const
interface Look { name: string; dur: number; loop: boolean; at: (((t: number) => ArrayLike<number>) | null)[]; /** Moments with the mouth shut and wide open. */ ends?: [number, number] }
const looks = new Map<AnimationClip, Look>()
/** Plays expressions: hero.feel('smile'). Goes back to the calm face, or the one set as usual. */
export class Face {
  private dots?: ToyEyes; private mien?: Mien; /** Seconds that a body of one's own still talks. */ private talks = 0
  private bones: (Object3D | undefined)[]; private rest: Quaternion[]; private now?: Look; private t = 0; private fade = 1; private from: Quaternion[]; private until = 0
  /** Expression when nothing else happens. */ usual = 'calm'
  /** Radians that its eyes are turned to his left and down, on top of what the face shows. */ readonly eyes = { left: 0, down: 0 }
  /** How far he yawns, 0..1: over what the face shows his mouth opens and his eyes close. */ yawn = 0
  private gape = 0; private first = true
  /** What it shows until it is told otherwise: the mood he is in. */ get lasting() { return this.until ? this.usual : this.dots?.asleep ? 'asleep' : this.mien?.name ?? this.now?.name ?? this.usual }
  /** How open the mouth is while it talks, 0..1, if a voice says so. */ level?: () => number
  constructor(readonly g: Game, root: Object3D, readonly family: string, id = 0) { this.bones = BONES.map((n) => root.getObjectByName(n)); this.rest = this.bones.map((b) => b?.quaternion.clone() ?? new Quaternion()); this.from = this.rest.map((r) => r.clone()); this.t = id * 1.37 % 5; if (family === 'universal') this.mien = Mien.of(root, id)
    if (!this.bones[0] && family === 'toy') {
      const eyes = new ToyEyes(id)
      if (eyes.fit(root)) this.dots = eyes
    }
  }
  /** @internal Attach the same lids to a change of clothing. */ redress(root: Object3D) { this.dots?.fit(root) }
  get alive() { return !!this.bones[0] || !!this.dots || !!this.mien }
  private look(name: string): Look | undefined {
    const c = this.g.assets.clip(`${this.family}/face_${name}`); if (!c) return; let l = looks.get(c)
    if (!l) looks.set(c, l = { name, dur: c.duration || 0.01, loop: !!this.g.assets.meta('clip', `${this.family}/face_${name}`)?.loop, at: BONES.map((b) => { const tr = c.tracks.find((x) => x.name === b + '.quaternion'), i = (tr as any)?.createInterpolant(); return i ? (t: number) => i.evaluate(t) : null }) }); return l
  }
  /** Shows a feeling for some seconds (0: until told otherwise). Unknown names are ignored. */
  show(name: string, seconds = 1.2) {
    if (this.mien) { if (name === 'talk') this.talks = seconds || Infinity; else if (this.mien.has(name)) { this.mien.show(name); this.until = seconds; this.first = false } return }
    if (this.dots) {
      if (name !== 'asleep' && !this.dots.asleep && name !== this.usual) return
      this.dots.asleep = name === 'asleep'
      this.until = seconds
      return
    }
    const l = this.look(name); if (!l || (this.now === l && l.loop)) { if (l) this.until = seconds ? this.until + 0 : 0; return } this.bones.forEach((b, i) => { if (b) this.from[i].copy(b.quaternion) }); this.now = l; this.t = l.loop ? this.t : 0; this.fade = 0; this.until = seconds }
  /** Makes a face at once, for a picture. */ settle(name: string) { if (this.mien) return this.mien.settle(name); this.show(name, 0); this.fade = 1; this.t = 0.3; this.update(1e-4) }
  update(dt: number) {
    if (this.mien) { if (this.until > 0 && (this.until -= dt) <= 0) { this.until = 0; this.mien.show(this.usual) } else if (this.first) { this.first = false; this.mien.show(this.usual) } if (this.talks > 0 && (this.talks -= dt) <= 0) this.level = undefined; this.mien.update(dt, this.eyes, this.yawn, this.talks > 0, this.level); return }
    if (this.dots) {
      if (this.until > 0 && (this.until -= dt) <= 0) this.show(this.usual, 0)
      this.dots.update(dt, this.yawn)
      return
    }
    if (!this.alive) return; this.t += dt; this.fade = Math.min(1, this.fade + dt * 8); if (this.until > 0 && (this.until -= dt) <= 0) { this.until = 0; this.level = undefined; if (this.now?.name !== this.usual) this.show(this.usual, 0) }
    if (!this.now) { this.show(this.usual, 0); this.fade = 1; if (!this.now) return } const l = this.now as Look, t = l.loop ? this.t % l.dur : Math.min(this.t, l.dur)
    this.bones.forEach((b, i) => { if (!b) return; const f = l.at[i]; if (f && i === JAW && this.level && l.name === 'talk') { const [shut, open] = l.ends ??= mouthed(l, this.rest[i]); wide.fromArray(f(open) as any); q.fromArray(f(shut) as any).slerp(wide, this.level()) } else if (f) q.fromArray(f(t) as any); else q.copy(this.rest[i]); b.quaternion.copy(this.from[i]).slerp(q, this.fade) })
    // A player can interrupt a yawn at its widest. Let the jaw and eyelids close over a few frames.
    this.gape = Math.max(this.yawn, this.gape - 8 * dt)
    if (this.gape > 0) for (const [i, name] of YAWNS) { const f = this.look(name)?.at[i]; if (f) this.bones[i]?.quaternion.slerp(q.fromArray(f(0.3) as any), this.gape) }
    const { left, down } = this.eyes; if (left || down) for (let i = 0; i < 2; i++) this.bones[i]?.quaternion.premultiply(q.set(Math.sin(down / 2), Math.sin(left / 2), 0, 1).normalize())
  }
}
/** When in a talking face the jaw is nearest to its rest, and when furthest from it. */
function mouthed(l: Look, rest: Quaternion): [number, number] { let shut = 0, open = 0, lo = Infinity, hi = -1; for (let i = 0; i < 40; i++) { const t = i / 40 * l.dur, a = q.fromArray(l.at[JAW]!(t) as any).angleTo(rest); if (a < lo) { lo = a; shut = t } if (a > hi) { hi = a; open = t } } return [shut, open] }

// On the toy rig the dots are separate islands of paint bound to the
// head. Cache only the replacement skin indices. The movement belongs
// to a bone on each copy of the character.
const dotsOf = new WeakMap<BufferGeometry, { geometry: BufferGeometry; y: number; size: number } | null>()
function dots(m: SkinnedMesh, index: number) {
  const g = m.geometry
  const old = dotsOf.get(g)
  if (old !== undefined) return old
  dotsOf.set(g, null)
  const { position, skinIndex, skinWeight, _region } = g.attributes
  const paint = g.userData.regions?.indexOf('paint') ?? -1
  if (paint < 0 || !_region || index < 0 || !skinWeight || !skinIndex) return null
  const bind = m.skeleton.boneInverses[index].clone().multiply(m.bindMatrix)
  const bounds = [new Box3(), new Box3()], v = new Vector3(), pins: number[] = []
  let left = 0
  for (let i = 0; i < position.count; i++) {
    if (_region.getX(i) !== paint || skinIndex.getX(i) !== index || skinWeight.getX(i) < 0.995) continue
    v.fromBufferAttribute(position as BufferAttribute, i).applyMatrix4(bind)
    if (v.x > 0) left++
    bounds[v.x > 0 ? 0 : 1].expandByPoint(v)
    pins.push(i)
  }
  const [l, r] = bounds
  // The coarsest eyes can be as small as two triangles. Reject models
  // where paint covers the whole face, or just one side of it.
  if (left < 3 || pins.length - left < 3) return null
  const size = l.max.y - l.min.y, y = (l.min.y + l.max.y) / 2
  if (size < 1e-5 || l.min.z < size || l.min.x < 0.55 * size || l.min.y < size ||
    l.max.x - l.min.x > 1.6 * size || l.max.x - l.min.x < 0.35 * size ||
    Math.max(Math.abs(l.min.x + r.max.x), Math.abs(l.max.x + r.min.x), Math.abs(l.min.y - r.min.y), Math.abs(l.max.y - r.max.y)) > 0.35 * size) return null
  const { geometry, skin } = reskin(g)
  for (const i of pins) skin.setX(i, m.skeleton.bones.length)
  const result = { geometry, y, size }
  dotsOf.set(g, result)
  return result
}
/** Both eyes close around the same height. In the open position the
 * lid transform cancels its bind offset exactly at every detail level. */
class ToyEyes {
  private readonly lid = new Bone()
  private y = 0
  private size = 0
  asleep = false
  private closed = 0
  private time = 0
  private next: number
  private count = 0
  constructor(private readonly id: number) {
    this.next = 1.2 + Math.abs(Math.sin(id * 3.83)) * 2.3
    this.lid.name = 'eyelids'
  }
  fit(root: Object3D) {
    const head = root.getObjectByName('head') as Bone
    if (!head?.isBone) return false
    root.traverse((o) => {
      const m = o as SkinnedMesh
      if (!m.isSkinnedMesh || m.name === 'shade') return
      const { bones, boneInverses } = m.skeleton, i = bones.indexOf(head)
      if (i < 0 || bones.includes(this.lid)) return
      const mark = dots(m, i)
      if (!mark) return
      if (!this.size) {
        this.size = mark.size; this.y = mark.y
        this.lid.position.y = this.y
      }
      const inverse = new Matrix4().makeTranslation(0, -this.y, 0).multiply(boneInverses[i])
      m.skeleton = new Skeleton([...bones, this.lid], [...boneInverses, inverse])
      m.geometry = mark.geometry
    })
    if (this.size && !this.lid.parent) head.add(this.lid)
    return !!this.size
  }
  update(dt: number, yawn: number) {
    this.time += dt
    // A brief close and a slower opening. Independent intervals leave
    // two people looking at one another free to blink at different times.
    const t = this.time - this.next
    let blink = 0
    if (t >= 0) {
      if (t > 0.225) this.next = this.time + 2.1 + 2.9 * Math.abs(Math.sin(++this.count * 1.629 + this.id))
      else blink = Math.max(0, Math.min(t / 0.074, (0.225 - t) / 0.12, 1))
    }
    this.closed = this.asleep ? Math.min(1, this.closed + dt / 0.21) : Math.max(0, this.closed - dt / 0.14)
    const u = Math.max(this.closed, blink, yawn), k = u * u * (3 - 2 * u)
    this.lid.scale.y = 1 - k * 0.86
    this.lid.position.y = this.y - this.size * 0.12 * k
    this.lid.position.z = this.size * 0.065 * k
  }
}
