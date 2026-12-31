// The face of a body: it blinks, looks about, talks and feels. Every feeling is a handful of numbers for lids, brows, jaw and mouth, and what
// it does at a moment lies between where it was and where it wants to be. Talk is laid over whatever he feels, so one can speak in tears.
import { Object3D, Quaternion, Vector3 } from 'three'

/** What stands on the model for its face, in plain numbers. K: metres that 1 is for its head, in the lengths of its bones; up: turns from the axes of the body into those of the head, and of the jaw. */
export interface Features { K: number; up: number[]; low: number[]; eyes: { bone: string; lids?: [string, string]; /** How far its upper lid has to turn to close, and its lower one. */ shut: number; rise: number }[]; mouth: boolean; brows: boolean; /** How far the mouth opens, as a share of that of a person: one that is sewn up tugs at its stitches. */ gape: number }
/** lid: how far the upper lids hang, 1 is closed and below 0 wide open; squint: how far the lower ones come up; brow: higher, or lower; tilt: 1 the inner ends up in sorrow, -1 down in anger; jaw: how open; smile: corners up, or down; wide: apart, or pursed; lip: the upper lip shows teeth; low: the lower one does; down: where he looks; shake: he trembles. */
type Show = readonly [lid: number, squint: number, brow: number, tilt: number, jaw: number, smile: number, wide: number, lip: number, low: number, down: number, shake: number]
const SHOWS: Record<string, Show> = {
  calm: [0, 0, 0, 0, 0, 0.12, 0, 0, 0, 0, 0], talk: [0, 0, 0.1, 0, 0, 0.1, 0, 0, 0, 0, 0], smile: [0.06, 0.45, 0.25, 0.05, 0.03, 0.8, 0.55, 0.1, 0, 0, 0], joy: [-0.05, 0.6, 0.7, 0.1, 0.5, 1, 0.75, 0.3, 0.1, 0, 0],
  stern: [0.12, 0.35, -0.55, -0.7, 0, -0.25, -0.1, 0, 0, 0, 0], rage: [-0.05, 0.5, -0.7, -1, 0.42, -0.5, 0.5, 0.8, 0.6, 0, 0.35], effort: [0.32, 0.8, -0.6, -0.6, 0.1, -0.2, 0.75, 0.6, 0.55, 0, 0.3], shout: [-0.15, 0.2, 0.1, -0.35, 0.95, -0.1, 0.15, 0.35, 0.3, 0, 0],
  pain: [0.72, 0.9, -0.35, 0.75, 0.3, -0.55, 0.75, 0.7, 0.4, 0, 0.2], shock: [-0.35, -0.2, 1, 0.3, 0.75, -0.1, -0.45, 0.1, 0, 0, 0], sad: [0.22, 0.1, 0.1, 0.9, 0, -0.75, -0.15, 0, 0.1, 0.22, 0], cry: [0.6, 0.8, 0.05, 1, 0.4, -0.9, 0.35, 0.25, 0.5, 0.18, 0.4],
  laugh: [0.78, 0.9, 0.5, 0.1, 0.78, 1, 0.8, 0.5, 0.1, 0, 0], asleep: [1, 0.2, 0.05, 0.1, 0.06, 0, 0, 0, 0, 0, 0], dazed: [0.38, 0.05, 0.35, 0.5, 0.2, -0.2, -0.1, 0, 0.1, 0, 0], dead: [0.7, 0, 0.05, 0.2, 0.22, -0.15, 0, 0, 0.05, 0, 0],
}
/** The faces there are, by their names. */ export const FEELINGS = Object.keys(SHOWS)
const LID = 0, SQUINT = 1, BROW = 2, TILT = 3, JAW = 4, SMILE = 5, WIDE = 6, LIP = 7, LOW = 8, DOWN = 9, SHAKE = 10, N = 11
/** What a mouth does while it speaks: jaw, wide, lip, low; and how long it stays so, in seconds. */
const SOUNDS = [[1, 0.15, 0.15, 0.3, 0.13], [0.55, 0.75, 0.3, 0.3, 0.1], [0.72, -0.75, 0, 0.1, 0.12], [0, 0, 0, 0, 0.06], [0.36, -0.95, 0, 0, 0.1], [0.2, 0.3, 0.1, 0.5, 0.07], [0.85, 0.4, 0.2, 0.25, 0.11]] as const
const STRAIGHT = { left: 0, down: 0 }, _q = new Quaternion(), _r = new Quaternion(), _v = new Vector3(), _x = new Vector3(1, 0, 0), ease = (x: number) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }

/** One bone of a face: how it rests, and what leads from the axes of the body into those of what it hangs on. */
class Part {
  private readonly q: Quaternion; private readonly p: Vector3
  constructor(readonly o: Object3D, private readonly up: Quaternion, private readonly K: number) { this.p = o.position.clone(); this.q = up.clone().invert().multiply(o.quaternion) }
  /** Moves it by so many heads and turns it: about x (down) and y (to his left), or about z. */
  set(x: number, y: number, z: number, down = 0, left = 0, roll = 0) {
    const { o, up, K } = this; o.position.copy(this.p).add(_v.set(x * K, y * K, z * K).applyQuaternion(up)); _r.set(Math.sin(down / 2), 0, 0, Math.cos(down / 2)); if (left) _r.premultiply(_q.set(0, Math.sin(left / 2), 0, Math.cos(left / 2))); if (roll) _r.premultiply(_q.set(0, 0, Math.sin(roll / 2), Math.cos(roll / 2)))
    o.quaternion.copy(up).multiply(_r).multiply(this.q)
  }
}
export class Mien {
  /** Found on a model of one's own; nothing on all others. */
  static of(root: Object3D, id: number): Mien | undefined { let f: Features | undefined; root.traverse((o) => { f ??= o.userData.features as Features | undefined }); return f && new Mien(root, f, id) }
  private readonly eyes: { ball?: Part; up?: Object3D; lo?: Object3D; upQ: Quaternion; loQ: Quaternion; shut: number; rise: number }[]; private readonly brows: (Part | undefined)[]; private readonly corners: (Part | undefined)[]; private readonly jaw?: Part; private readonly lips: (Part | undefined)[]
  /** What it shows now, and what it wants to show. */ private readonly now = new Float64Array(N); private want: Show = SHOWS.calm; name = 'calm'
  private readonly rnd: () => number; private t: number; private blinkAt: number; private lookAt = 0; private left = 0; private down = 0; private aimL = 0; private aimD = 0; private sound: typeof SOUNDS[number] = SOUNDS[3]; private next = 0; private readonly say = new Float64Array(4); /** How far the talk is laid over it. */ private speaks = 0
  constructor(root: Object3D, private readonly f: Features, id: number) {
    const up = new Quaternion().fromArray(f.up), low = new Quaternion().fromArray(f.low), part = (n: string, q = up) => { const o = root.getObjectByName(n); return o && new Part(o, q, f.K) }
    this.eyes = f.eyes.map((e) => { const u = e.lids && root.getObjectByName(e.lids[0]), l = e.lids && root.getObjectByName(e.lids[1]); return { ball: part(e.bone), up: u, lo: l, upQ: u?.quaternion.clone() ?? new Quaternion(), loQ: l?.quaternion.clone() ?? new Quaternion(), shut: e.shut, rise: e.rise } })
    this.brows = f.brows ? [part('brow_l'), part('brow_r')] : []; this.corners = f.mouth ? [part('mouth_l'), part('mouth_r')] : []; this.lips = f.mouth ? [part('lip_up'), part('lip_lo', low)] : []; this.jaw = f.gape ? part('jaw') : undefined
    // Two who look at one another do not blink together.
    let s = (id * 7919 + 13) % 2147483647 || 1; this.rnd = () => (s = s * 16807 % 2147483647) / 2147483647; this.t = this.rnd() * 9; this.blinkAt = this.t + 1 + this.rnd() * 3; this.now.set(this.want)
  }
  get asleep() { return this.name === 'asleep' || this.name === 'dead' }
  has(name: string) { return name in SHOWS }
  show(name: string) { if (!(name in SHOWS)) return; this.name = name; this.want = SHOWS[name] }
  /** Makes a face at once, looks straight ahead and does not blink: for a picture. 'talk' is somebody in the middle of a word. */
  settle(name: string) { this.show(name); this.now.set(this.want); this.blinkAt = this.lookAt = this.next = Infinity; this.aimL = this.aimD = this.left = this.down = 0; if (name === 'talk') { this.speaks = 1; this.sound = SOUNDS[6]; this.say.set([0.75, 0.4, 0.2, 0.25]) } this.update(1e-4, STRAIGHT, 0, name === 'talk') }
  /** eyes: how far he looks aside and down on top of it; talks: he is speaking, level: how loud just now, if a voice says so. */
  update(dt: number, eyes: { left: number; down: number }, yawn: number, talks: boolean, level?: () => number) {
    const { now, want, say, rnd, f } = this, k = 1 - Math.exp(-dt * (this.name === 'shock' || this.name === 'pain' ? 26 : 13)); this.t += dt; for (let i = 0; i < N; i++) now[i] += (want[i] - now[i]) * k
    // Blinks: quick to close, slower to open, now and then two in a row; and one with every wide look elsewhere.
    let blink = 0; const b = this.t - this.blinkAt; if (b >= 0) { if (b > 0.2) this.blinkAt = this.t + (rnd() < 0.16 ? 0.05 : 1.6 + rnd() * 3.6); else blink = b < 0.06 ? ease(b / 0.06) : ease((0.2 - b) / 0.13) }
    if (this.t > this.lookAt) { const far = rnd() < 0.3, a = this.aimL, awake = this.asleep || this.name === 'dazed' ? 0.3 : 1; this.lookAt = this.t + (far ? 0.4 + rnd() : 0.7 + rnd() * 2.6); this.aimL = (rnd() - 0.5) * (far ? 0.62 : 0.14) * awake; this.aimD = (rnd() - 0.45) * (far ? 0.22 : 0.08) * awake; if (Math.abs(this.aimL - a) > 0.3 && b < -0.3) this.blinkAt = this.t }
    const jump = 1 - Math.exp(-dt * 42); this.left += (this.aimL + eyes.left - this.left) * jump; this.down += (this.aimD + eyes.down + now[DOWN] - this.down) * jump; const left = Math.max(-0.62, Math.min(0.62, this.left)), down = Math.max(-0.42, Math.min(0.5, this.down))
    // Speech: one shape of the mouth after the other, as open as the voice is loud.
    this.speaks += ((talks ? 1 : 0) - this.speaks) * (1 - Math.exp(-dt * 16))
    if (talks && this.t > this.next) { this.sound = SOUNDS[Math.floor(rnd() * SOUNDS.length)]; this.next = this.t + this.sound[4] * (0.8 + rnd() * 0.7) } const loud = level ? Math.min(1.05, 0.3 + 1.7 * level()) /* it is seen from some metres away */ : 0.75 + 0.25 * Math.sin(this.t * 2.3) * Math.sin(this.t * 1.1 + 2), quick = 1 - Math.exp(-dt * 24)
    for (let i = 0; i < 4; i++) say[i] += ((talks ? this.sound[i] * (i ? 1 : loud) : 0) - say[i]) * quick
    const s = this.speaks, Y = yawn * yawn * (3 - 2 * yawn), shake = now[SHAKE] ? now[SHAKE] * Math.sin(this.t * 61) * 0.6 : 0, laugh = this.name === 'laugh' ? 0.5 + 0.5 * Math.sin(this.t * 19) : 1, jaw = Math.min(1.1, now[JAW] * (1 - 0.65 * s) * (0.6 + 0.4 * laugh) + say[0] * s + Y * 1.05) * f.gape, wide = now[WIDE] * (1 - 0.4 * s) + say[1] * s - Y * 0.35, smile = now[SMILE] * (1 - 0.25 * s) - Y * 0.2, up = now[LIP] * (1 - 0.5 * s) + say[2] * s + Y * 0.4, lo = now[LOW] * (1 - 0.5 * s) + say[3] * s + Y * 0.2
    const lid = Math.max(blink, now[LID], Y * 0.85) + (now[LID] < 0 ? now[LID] * (1 - blink) : 0), squint = Math.max(now[SQUINT], Y * 0.6, blink * 0.4)
    for (const e of this.eyes) {
      e.ball?.set(0, 0, 0, down, left); const hang = lid >= 0 ? lid + (1 - lid) * Math.max(0, down) * 0.55 - Math.max(0, -down) * 0.2 * (1 - lid) : lid; if (e.up) e.up.quaternion.copy(e.upQ).multiply(_q.setFromAxisAngle(_x, e.shut * hang)); if (e.lo) e.lo.quaternion.copy(e.loQ).multiply(_q.setFromAxisAngle(_x, -e.rise * (squint - Math.max(0, down) * 0.6)))
    }
    const lift = now[BROW] + blink * -0.12 + Y * 0.4; for (let i = 0; i < 2; i++) { const x = i ? -1 : 1; this.brows[i]?.set(-x * 0.0016 * Math.max(0, -now[BROW]), 0.0088 * lift - 0.0012 * Math.abs(now[TILT]), -0.0032 * Math.max(0, lift) + 0.0014 * Math.max(0, -lift), 0, 0, -x * 0.34 * now[TILT] + shake * 0.02) }
    this.jaw?.set(0, shake * 0.0006, 0, jaw * 0.36); for (let i = 0; i < 2; i++) { const x = i ? -1 : 1; this.corners[i]?.set(x * (0.0075 * wide + 0.0028 * Math.max(0, smile)), 0.0105 * smile - 0.003 * jaw, wide < 0 ? -0.0075 * wide * 0.6 : -0.003 * wide) }
    this.lips[0]?.set(0, 0.0052 * up - 0.0012 * Math.max(0, -wide), wide < 0 ? -0.0065 * wide : 0); this.lips[1]?.set(0, -0.0055 * lo + 0.0012 * Math.max(0, -wide), wide < 0 ? -0.0055 * wide : 0)
  }
}
