// The bottle somebody drinks from. It is in the hand that goes to the mouth, which puts away what it holds meanwhile, and finds the mouth by itself where arms are short or missing. For whoever looks out of the eyes
// of the one who drinks it comes up before them. For show only: it asks the flask how far a sip has come.
import { Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Flask } from '../flask'
import { clamp } from '../../core/math'
import { STEP } from '../../core/time'
import { finishSculpt, Maker } from '../../render/sculpt'

type Body = Flask['who'] & { height?: number; eye?: number; radius?: number; rig?: unknown; socket?: unknown; part?(n: string, out: Vector3): Vector3; holding?(slot: string): Object3D | undefined }
interface Sip { ob: Object3D; hand: 'left' | 'right'; /** What the hand has put away, and whether it was to be seen. */ away?: Object3D; shown?: boolean }
const UP = new Vector3(0, 1, 0), _f = new Vector3(), _h = new Vector3(), _m = new Vector3(), _n = new Vector3(), _v = new Vector3(), _q = new Quaternion()
const ease = (x: number, a: number, b: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
/** Metres from its middle to its mouth, for somebody of 1.75 m. */
const NECK = 0.135
/** A traveller's bottle: round shoulders, a leather base with straps, and the drink that shows between them. */
function bottle(color: string): Object3D {
  const m = new Maker(5); m.paint(color, 'gloss'); m.lathe([[0.05, -0.096], [0.066, -0.08], [0.07, -0.05], [0.068, -0.012], [0, -0.01]], 14); m.paint('#d9ecef', 'gloss'); m.lathe([[0.068, -0.012], [0.06, 0.02], [0.034, 0.05], [0.025, 0.066], [0.024, 0.112], [0.033, 0.118], [0.033, NECK], [0.02, NECK], [0.018, 0.06], [0, 0.05]], 14)
  m.paint('#7a4d2c', 'cloth'); m.cylinder(0.054, 0.02, { sides: 14 }).at(0, -0.098, 0); m.ring(0.071, 0.009).turn(Math.PI / 2, 0, 0).at(0, -0.014, 0); for (const a of [0, 1, 2]) m.box(0.016, 0.09, 0.007, 0).at(0, -0.055, 0.069).turn(0, a * Math.PI * 2 / 3, 0); return finishSculpt(m, { shade: 0.2 }, 4)
}

export class Bottles {
  private out = new Map<Flask, Sip>()
  constructor(readonly g: Game) {}
  frame(all: Set<Flask>, alpha: number) {
    for (const [f, s] of this.out) if (!f.drinking || !all.has(f)) { this.free(s); s.ob.removeFromParent(); this.out.delete(f) }
    for (const f of all) if (f.drinking) this.pour(f, clamp((f.drinking + (this.g.paused ? 0 : alpha) * STEP) / (f.o.seconds ?? 1)))
  }
  clear() { for (const s of this.out.values()) { this.free(s); s.ob.removeFromParent() } this.out.clear() }
  private free(s: Sip) { if (s.away) s.away.visible = s.shown!; s.away = undefined }
  private pour(f: Flask, k: number) {
    const { g } = this, e = f.who as Body, tall = e.height ?? 1.6, own = e.part && (e.rig || e.socket) ? e : undefined, big = e.rig ? 2 * (tall - (e.eye ?? tall * 0.93)) : tall * 0.3 /* metres that its head is high */, size = tall / 1.75 * (0.85 + big / tall), at = e.drawnAt, p = g.players.find((q) => q.entity === e), eyes = p?.local && !p.bot && p.camera.mode === 'first' ? g.render.rigs[p.view]?.three : undefined; let s = this.out.get(f)
    if (!s) { const ob = bottle(typeof f.o.color === 'string' ? f.o.color : '#3ddc74'); ob.traverse((x) => { if ((x as Mesh).isMesh) { x.castShadow = true; Object.assign(x, { rests: true }) } }); g.scene.add(ob); this.out.set(f, s = { ob, hand: 'right' }) }
    // Up to the mouth, there for a while, and down again.
    const lift = ease(k, 0.08, 0.3) * (1 - ease(k, 0.72, 0.92)), { ob } = s; ob.scale.setScalar(size * Math.min(1, k * 12, (1 - k) * 14 + 0.01))
    if (eyes) { const q = eyes.quaternion; ob.scale.setScalar(ob.scale.x / size); ob.position.set(0.17 - lift * 0.12, -0.3 + lift * 0.17, -0.42 + lift * 0.04).applyQuaternion(q).add(eyes.position); ob.quaternion.copy(q).multiply(_q.setFromAxisAngle(_v.set(1, 0, -0.3).normalize(), 0.25 + lift * 1.75)); return }
    const fwd = _f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), head = own ? own.part!('head', _m) : _m.copy(at).addScaledVector(UP, tall * 0.8); let near = tall * 0.42
    if (own) for (const n of ['right', 'left'] as const) { const d = own.part!(n, _v).distanceTo(head) + (n === s.hand ? 0 : tall * 0.03); if (d < near || n === 'right') { near = d; if (n !== s.hand) { this.free(s); s.hand = n } _h.copy(_v) } } else _h.copy(at).addScaledVector(UP, tall * 0.5).addScaledVector(fwd, (e.radius ?? 0.3) + 0.05)
    const hold = own?.holding?.(s.hand); if (hold !== s.away) { this.free(s); if (hold) { s.shown = hold.visible; hold.visible = false; s.away = hold } }
    // With its neck to the lips and its bottom raised, whatever the hand does.
    const neck = _n.copy(UP).lerp(_v.copy(fwd).multiplyScalar(-0.85).addScaledVector(UP, -0.4), lift).normalize(); if (own && !e.rig) own.part!('mouth', head).addScaledVector(fwd, tall * 0.02); else head.addScaledVector(fwd, own ? big * 0.48 : (e.radius ?? 0.3) * 0.75).addScaledVector(UP, own ? tall * 0.035 : 0); head.addScaledVector(neck, -NECK * size)
    ob.position.copy(_h).lerp(head, lift * clamp((_h.distanceTo(head) / tall - 0.03) / 0.08)); ob.quaternion.setFromUnitVectors(UP, neck)
  }
}
