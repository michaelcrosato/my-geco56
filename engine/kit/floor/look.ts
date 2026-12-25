// What the pieces of a floor look like, one call to the graphics card for all of one mould: how they are built, crack, glow red, shake, tumble down and pop up again. Looks only.
import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Mesh } from 'three'
import type { Game } from '../../game'
import { clamp, EASES, fxRng, smooth, toColor, type Tint } from '../../core/math'
import { hook, type Hook } from '../../gpu/shader'
import type { Maker, Piece } from '../../render/sculpt'
import type { Floor, FloorOptions, FloorPiece } from '../floor'
import type { Plan } from './plan'

/** What a function that draws pieces is told about the one it draws. */
export class Mould {
  constructor(/** Its corners round its own middle, [x, z] in metres. */ readonly corners: [number, number][], /** Metres thick. */ readonly h: number) { this.r = Math.max(...corners.map((c) => Math.hypot(...c))) }
  /** Metres from its middle to the farthest corner. */ readonly r: number
  /** Its outline for m.plate, drawn in by so many metres and with corners rounded by so many. */
  outline(inset = 0.03, soft = 0.12): [number, number][] {
    const p = this.corners, n = p.length, out: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], lu = Math.hypot(b[0] - a[0], b[1] - a[1]), lv = Math.hypot(c[0] - b[0], c[1] - b[1]); if (lu < 1e-6 || lv < 1e-6) continue
      const ux = (b[0] - a[0]) / lu, uz = (b[1] - a[1]) / lu, vx = (c[0] - b[0]) / lv, vz = (c[1] - b[1]) / lv, dot = clamp(ux * vx + uz * vz, -1, 1), k = inset / Math.max(0.2, 1 + dot), x = b[0] + (uz + vz) * k, z = b[1] - (ux + vx) * k, turn = Math.acos(dot)
      if (turn < 0.3 || soft <= 0) { out.push([x, -z]); continue } const cut = Math.min(soft * Math.tan(turn / 2), lu * 0.4, lv * 0.4); for (const t of [0, 0.3, 0.7, 1]) out.push([x + cut * (vx * t * t - ux * (1 - t) ** 2), -(z + cut * (vz * t * t - uz * (1 - t) ** 2))])
    }
    return out
  }
  /** Where a line across it at x begins and ends, as z: for planks and stripes. */
  across(x: number, inset = 0.06): [number, number] | undefined { const p = this.corners, at: number[] = []; p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; if (a > x !== c > x) at.push(b + (d - b) * (x - a) / (c - a)) }); return at.length < 2 ? undefined : [Math.min(...at) + inset, Math.max(...at) - inset] }
}
export type FloorStyle = 'toy' | 'cake' | 'wood' | 'stone' | 'metal' | 'scifi' | 'grass' | 'ice' | 'glue'
type Lay = (inset: number, top: number, thick: number, bevel?: number, soft?: number) => Piece
interface Style { colors: string[]; /** What feet sound like on it. */ sound: string; /** What is heard when a piece cracks, and when it goes. */ crack: [string, number]; fall: [string, number]; /** Colour of its crumbs. */ crumbs: string; grip?: number; /** How far the colour turns from storey to storey, as a share of the colour wheel, so that one sees which is which. */ turn?: number; build(m: Maker, p: Mould, lay: Lay): void }
/** Built in white and grey where the colours of the floor are to show: those are laid over it. */
export const STYLES: Record<FloorStyle, Style> = {
  toy: { colors: ['#86d6cb', '#a9e3d8', '#fff1d6'], turn: 0.12, sound: 'wood', crack: ['impact_wood', 1.5], fall: ['pop', 0.6], crumbs: '#d9f0e4', build(m, p, lay) { m.paint('#5f8f96', 'plastic'); lay(0.08, -0.2, p.h - 0.2, 0); m.paint('#ffffff', 'plastic'); lay(0.025, 0, 0.27, 0.07); m.paint('#f1f1ec', 'plastic'); lay(Math.min(0.2, p.r * 0.2), 0.003, 0.03, 0) } },
  cake: { colors: ['#ffb3cf', '#ffffff', '#ffd9e6'], turn: 0.13, sound: 'wood', crack: ['impact_soft', 1.4], fall: ['pop', 0.5], crumbs: '#f7cf94', build(m, p, lay) {
    const t = (p.h - 0.16) / 3; m.paint('#e8ad62', 'matte'); lay(0.09, -0.14, t, 0); lay(0.09, -0.14 - t * 2, t, 0); m.paint('#fff1e0', 'matte'); lay(0.11, -0.14 - t, t, 0); m.paint('#ffffff', 'gloss'); lay(0.02, 0, 0.2, 0.08, 0.2)
    const hues = ['#ff5d8f', '#ffd23f', '#4cc9f0', '#7be07b'], n = Math.min(40, Math.round(p.r * p.r * 9)); for (let i = 0; i < n; i++) { const a = m.rng.range(0, 6.283), q = p.r * 0.84 * Math.sqrt(m.rng.next()), s = p.across(Math.sin(a) * q, 0.16), z = Math.cos(a) * q; if (!s || z < s[0] || z > s[1]) continue; m.paint(hues[i % 4], 'gloss'); m.box(0.032, 0.03, 0.11, 0).turn(0, m.rng.range(0, 3), 0).at(Math.sin(a) * q, 0.008, z) }
    for (const [i, [x, y]] of p.outline(0.05, 0.2).entries()) if (i % 3 === 1) { const l = 0.16 + 0.16 * m.rng.next(); m.paint('#ffffff', 'gloss'); m.cylinder(0.05, l, { top: 0.075, sides: 7, bevel: 0 }).at(x, -0.12 - l / 2, -y) } } },
  wood: { colors: ['#d9a468', '#c98f54', '#e2b27a'], sound: 'wood', crack: ['impact_wood', 0.9], fall: ['break_wood', 1], crumbs: '#c49360', build(m, p, lay) {
    m.paint('#7d6a5c', 'wood'); lay(0.1, -0.13, p.h - 0.13, 0, 0.05); m.paint('#ffffff', 'wood'); lay(0.02, 0, 0.16, 0.035, 0.06); const w = 0.36, n = Math.floor(p.r / w); for (let i = -n; i <= n; i++) { const s = p.across(i * w + 0.17); if (!s || s[1] - s[0] < 0.2) continue; m.paint('#4a372a'); m.box(0.018, 0.008, s[1] - s[0], 0).at(i * w + 0.17, 0.001, (s[0] + s[1]) / 2); m.paint('#5b5f66', 'iron'); for (const e of [-1, 1]) m.cylinder(0.024, 0.012, { sides: 6, bevel: 0 }).at(i * w + 0.17 - w / 2, 0.004, (s[0] + s[1]) / 2 + e * ((s[1] - s[0]) / 2 - 0.1)) } } },
  stone: { colors: ['#c4beb2', '#b2ada2', '#d2ccc0'], sound: 'stone', crack: ['impact_stone', 1.1], fall: ['break_stone', 0.9], crumbs: '#a8a296', build(m, p, lay) { m.paint('#8d8a86', 'stone'); lay(0.08, -0.12, p.h - 0.12, 0, 0.08).noise(0.035, 2.4); m.paint('#ffffff', 'stone'); lay(0.02, 0, 0.2, 0.045, 0.14); m.paint('#e9e6df', 'stone'); lay(Math.min(0.24, p.r * 0.24), 0.003, 0.02, 0, 0.1) } },
  metal: { colors: ['#b7bfc9', '#a5aeb9', '#c5ccd5'], sound: 'metal', crack: ['impact_metal', 1.2], fall: ['clank', 0.7], crumbs: '#ffb04a', build(m, p, lay) { m.paint('#565c64', 'iron'); lay(0.09, -0.1, p.h - 0.1, 0, 0.05); m.paint('#ffffff', 'iron'); lay(0.02, 0, 0.13, 0.025, 0.08); m.paint('#d8dce2', 'metal'); lay(Math.min(0.2, p.r * 0.2), 0.003, 0.02, 0, 0.06); m.paint('#6b727b', 'metal'); p.outline(Math.min(0.11, p.r * 0.12), 0).forEach(([x, y], i, l) => { if (l.length < 9 || i % 4 === 0) m.cylinder(0.035, 0.024, { sides: 6, bevel: 0 }).at(x, 0.008, -y) }) } },
  scifi: { colors: ['#ffffff', '#dfe6f0', '#eef3fa'], sound: 'metal', crack: ['beep', 0.6], fall: ['powerdown', 1.3], crumbs: '#5fe0ff', build(m, p, lay) { m.paint('#20262f', 'metal'); lay(0.09, -0.12, p.h - 0.12, 0, 0.06); m.paint('#4a5564', 'enamel'); lay(0.02, 0, 0.14, 0.03, 0.12); m.paint('#58dcff', 'neon'); lay(Math.min(0.15, p.r * 0.16), 0.003, 0.02, 0, 0.1); m.paint('#3b4452', 'enamel'); lay(Math.min(0.185, p.r * 0.2), 0.006, 0.02, 0, 0.09); m.paint('#58dcff', 'neon'); lay(0.055, -0.3, 0.035, 0, 0.06) } },
  grass: { colors: ['#ffffff', '#eaf6d8', '#f6ffe6'], sound: 'grass', crack: ['break_stone', 1.6], fall: ['break_stone', 0.7], crumbs: '#8a6240', build(m, p, lay) {
    m.paint('#8f6743', 'matte'); lay(0.06, -0.1, p.h - 0.1, 0.1, 0.16).noise(0.05, 2); m.paint('#6fbf4b', 'matte'); lay(0.015, 0, 0.2, 0.07, 0.16); const n = Math.min(26, Math.round(p.r * p.r * 5)); for (let i = 0; i < n; i++) { const a = m.rng.range(0, 6.283), q = p.r * 0.8 * Math.sqrt(m.rng.next()), x = Math.sin(a) * q, z = Math.cos(a) * q, s = p.across(x, 0.12); if (!s || z < s[0] || z > s[1]) continue; if (i % 6 === 0) { m.paint(['#fff4d6', '#ffd23f', '#ff9ec0'][i % 3], 'matte'); m.ball(0.045, 6).at(x, 0.055, z) } else { m.paint('#8fd663', 'matte'); m.cone(0.03, 0.11, 4).at(x, 0.05, z) } } } },
  ice: { colors: ['#ffffff', '#e4f5ff', '#f2fbff'], sound: 'snow', crack: ['ice', 1.4], fall: ['break_glass', 0.6], crumbs: '#dff4ff', grip: 0.2, build(m, p, lay) { m.paint('#5fa9cf', 'ice'); lay(0.07, -0.1, p.h - 0.1, 0, 0.1).to('#a9dcf0'); m.paint('#f4fbff', 'matte'); lay(0.02, 0, 0.16, 0.06, 0.12); m.paint('#a8dcf4', 'gloss'); lay(Math.min(0.13, p.r * 0.15), 0.003, 0.03, 0, 0.12) } },
  glue: { colors: ['#ffffff', '#fff0cf', '#fff7e4'], sound: 'water', crack: ['impact_wood', 0.8], fall: ['splat', 0.7], crumbs: '#ffc23a', grip: 2, build(m, p, lay) { m.paint('#9a6b3c', 'wood'); lay(0.08, -0.12, p.h - 0.12, 0, 0.06); m.paint('#ffb21f', 'gloss'); lay(0.03, 0.02, 0.17, 0.075, 0.2); for (const [i, [x, y]] of p.outline(0.06, 0.2).entries()) if (i % 3 === 0) { const l = 0.2 + 0.26 * m.rng.next(); m.cylinder(0.05, l, { top: 0.08, sides: 7, bevel: 0 }).at(x, -0.08 - l / 2, -y) } for (let i = 0; i < Math.min(9, p.r * 5); i++) { const a = m.rng.range(0, 6.283), q = p.r * 0.6 * m.rng.next(); m.paint('#ffd163', 'gloss'); m.ball(0.05 + 0.05 * m.rng.next(), 7).scale(1, 0.4, 1).at(Math.sin(a) * q, 0.03, Math.cos(a) * q) } } },
}
/** Cracks that spread as it wears, and the red glow of what is about to go: iState holds heat, cracks, flash and a number of its own. */
const PIECE: Hook = {
  name: 'floor piece', attrs: 'iState: vec4f', vary: 'state: vec4f, lie: vec3f', vertex: 'v.state = in.iState; v.lie = p;',
  defs: `#include noise
fn shards(p: vec2f) -> f32 { let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = vec2f(f32(x), f32(y)); let q = c + 0.1 + 0.8 * vec2f(hash21(i + c), hash21(i + c + 37.0)) - f; let d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) { b = d; } } } return sqrt(b) - sqrt(a); }`,
  surface: `
  let hot = v.state.x; let much = max(v.state.y, hot * 0.8);
  if (much > 0.002) {
    let q = v.lie.xz + v.lie.y * vec2f(0.4, 0.7) + v.state.w * 9.0; let far = length(v.lie.xz) + 0.35 * noise2(q * 3.0); let w = 0.025 + 0.1 * much;
    let line = smoothstep(w, w * 0.25, shards(q * 1.55)) * smoothstep(much * 2.6, much * 2.6 - 0.7, far);
    s.albedo = mix(s.albedo, s.albedo * vec3f(0.16, 0.1, 0.1), line * 0.92); s.albedo = mix(s.albedo, vec3f(0.95, 0.06, 0.05), hot * 0.8); s.glow += vec3f(1.0, 0.12, 0.03) * hot * (0.12 + 2.2 * line);
  }
  s.glow += s.albedo * v.state.z;`,
}
interface Move { piece: FloorPiece; /** 'shake' and 'still' stay with their piece, the others run out. */ how: 'shake' | 'fall' | 'rise' | 'leave' | 'still'; t: number; long: number; /** Where it was let go, in the world. */ from?: Matrix4; vy: number; spin: Vector3; wet: boolean; wait: number; phase: number }
interface Group { meshes: InstancedMesh[]; state: InstancedBufferAttribute }
const _m = new Matrix4(), _inv = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), _t = new Quaternion(), UP = new Vector3(0, 1, 0), NONE = new Matrix4().makeScale(0, 0, 0)
export class FloorLook {
  private g: Game; private groups: Group[] = []; private of: { group: Group; id: number; turn: number; seed: number }[] = []; private moves = new Map<FloorPiece, Move>(); private stop: () => void; private styles: Style[] = []; private heard = 0; private seen = 0; private mat?: MeshStandardMaterial
  constructor(readonly floor: Floor, plan: Plan, style: FloorStyle, o: FloorOptions) {
    const g = this.g = floor.g, lists = new Map<string, FloorPiece[]>(), hue = new Color(), how = (p: FloorPiece): FloorStyle => p.o.style ?? (p.o.grip === undefined ? style : p.o.grip < 0.6 ? 'ice' : p.o.grip > 1.2 ? 'glue' : style); this.stop = g.frame((dt) => this.frame(g.paused ? 0 : dt * g.speed)) as unknown as () => void
    for (const p of floor.pieces) { const k = `${plan.cuts[p.place].mould}|${how(p)}`, l = lists.get(k); l ? l.push(p) : lists.set(k, [p]) }
    for (const [k, l] of lists) {
      const [mould, name] = k.split('|') as [string, FloorStyle], S = STYLES[name], M = new Mould(plan.moulds.get(mould)!, floor.h), own = o.model && name === style
      const model = g.model((m) => { const lay: Lay = (inset, top, thick, bevel = 0.04, soft = 0.12) => m.plate(M.outline(inset, soft), thick, bevel).turn(-Math.PI / 2, 0, 0).at(0, top - thick / 2, 0); own ? o.model!(m, M) : S.build(m, M, lay) }, { seed: 3, vary: own ? undefined : 0, fade: 0.12 })
      const state = new InstancedBufferAttribute(new Float32Array(l.length * 4), 4).setUsage(DynamicDrawUsage), group: Group = { meshes: [], state }, colors: Tint[] = (own ? o.colors : name === style ? o.colors ?? S.colors : S.colors) ?? ['#ffffff']
      for (const c of model.root.children as Mesh[]) {
        if (!c.isMesh || /_lod\d$/.test(c.name)) continue; this.mat ??= hook((c.material as MeshStandardMaterial).clone(), PIECE); const m = new InstancedMesh(c.geometry, this.mat, l.length); m.name = 'floor'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.noCollide = true; m.instanceMatrix.setUsage(DynamicDrawUsage); Object.assign(m, { perCopy: { iState: state } })
        l.forEach((p, i) => { toColor(p.o.color ?? colors[plan.cuts[p.place].hue % colors.length], hue); if (p.layer && !p.o.color) hue.offsetHSL((S.turn ?? 0.03) * p.layer, 0, -0.06 * p.layer); m.setColorAt(i, hue) }); floor._ob.add(m); group.meshes.push(m)
      }
      this.groups.push(group); l.forEach((p, i) => { this.of[p.i] = { group, id: i, turn: own && !mould.startsWith('slice') ? 0 : plan.cuts[p.place].turn, seed: (p.i * 0.618) % 1 }; this.styles[p.i] = S; this.put(p, p.none ? NONE : this.rest(p)); this.say(p, 0, 0, 0) })
    }
  }
  /** Where a piece lies when nothing moves it, in the floor's own metres. */
  private rest(p: FloorPiece, y = 0, size = 1, out = _m) { return out.compose(_p.set(p.x, -p.layer * this.floor.gap + y, p.z), _q.setFromAxisAngle(UP, this.of[p.i].turn), _s.setScalar(size)) }
  private put(p: FloorPiece, m: Matrix4) { const { group, id } = this.of[p.i]; for (const x of group.meshes) { x.setMatrixAt(id, m); x.instanceMatrix.needsUpdate = true } }
  private say(p: FloorPiece, heat: number, crack: number, flash: number) { const { group, id, seed } = this.of[p.i]; group.state.setXYZW(id, heat, crack, flash, seed); group.state.needsUpdate = true }
  private move(p: FloorPiece, how: Move['how'], long = 1, wait = 0): Move { const was = this.moves.get(p), m: Move = { piece: p, how, t: 0, long, vy: 0, spin: new Vector3(fxRng.range(-1, 1), fxRng.range(-0.4, 0.4), fxRng.range(-1, 1)).multiplyScalar(1.7), wet: false, wait, phase: was?.phase ?? 0 }; this.moves.set(p, m); return m }
  /** A few sounds at a time are enough, however many pieces go at once. */
  private hear([name, pitch]: [string, number], p: FloorPiece, volume: number) { const t = this.g.clock.time; if (t < this.heard) return; this.heard = t + 0.05; this.g.sfx?.(name, { at: p.pos, volume, pitch: pitch * fxRng.range(0.9, 1.12) }) }
  private crumbs(p: FloorPiece, scale: number) { const t = this.g.clock.time; if (t < this.seen) return; this.seen = t + 0.03; const at = p.pos; at.y -= this.floor.h * 0.6; this.g.fx?.('crumbs', at, { scale: scale * Math.min(2, this.floor.o.pieces ?? 1.6), color: this.styles[p.i].crumbs, sfx: false }) }
  warned(p: FloorPiece) { this.move(p, 'shake', Math.max(0.05, p.left)); this.hear(this.styles[p.i].crack, p, 0.45); this.crumbs(p, 0.6) }
  cracked(p: FloorPiece) { this.hear(this.styles[p.i].crack, p, 0.35); this.crumbs(p, 0.4) }
  fell(p: FloorPiece) { const m = this.move(p, 'fall', 3); m.from = this.rest(p, 0, 1, new Matrix4()).premultiply(this.floor._ob.matrixWorld); m.vy = -1.2; this.hear(this.styles[p.i].fall, p, 0.5); this.crumbs(p, 1) }
  /** It is there again at once, for the rules; for the eye all of them pop up in a wave from the middle. */
  came(p: FloorPiece) { this.move(p, 'rise', 0.5, Math.hypot(p.x, p.z) * 0.035 + p.layer * 0.12) }
  /** Nobody needs it any more: it shrinks away where it is, in a wave from the middle. */
  left(p: FloorPiece) { this.move(p, 'leave', 0.22, Math.hypot(p.x, p.z) * 0.03) }
  private frame(dt: number) {
    const F = this.floor, now = this.moves; for (const p of F.pieces) if (!now.has(p)) { if (p.state === 'coming') this.move(p, 'rise', 0.5); else if (p.wear > 0) this.move(p, 'still') }
    for (const [p, m] of now) {
      if (p.state === 'coming' && m.how === 'fall') { now.delete(p); this.move(p, 'rise', 0.5); continue } if (m.wait > 0) { m.wait -= dt; if (m.how !== 'leave') this.put(p, NONE); continue } m.t += dt
      if (m.how === 'shake') {
        if (p.state === 'firm') { m.how = 'still'; continue } const u = clamp(1 - p.left / m.long), f = (6 + 16 * u) * dt; m.phase += f; const beat = 0.5 + 0.5 * Math.sin(m.phase), hard = 0.012 + 0.028 * u
        this.rest(p, -Math.abs(Math.sin(m.phase * 2.3)) * hard * 1.6); _m.elements[12] += Math.sin(m.phase * 3.1) * hard; _m.elements[14] += Math.cos(m.phase * 2.7) * hard; this.put(p, _m); this.say(p, smooth(0, 0.15, m.t) * (0.55 + 0.45 * u) * (0.6 + 0.4 * beat), Math.max(p.wear, u), 0)
      } else if (m.how === 'fall') {
        const W = (this.g as any).water; m.vy = m.wet ? Math.max(-2.2, m.vy * Math.exp(-6 * dt) - 3 * dt) : m.vy - 19 * dt; const k = m.t * (m.wet ? 0.5 : 1), e = m.from!; e.decompose(_p, _q, _s); _p.y += m.vy * dt; e.compose(_p, _q, _s.setScalar(1)); const y = W?.height?.(_p.x, _p.z) as number | undefined
        if (y !== undefined && !m.wet && _p.y < y) { m.wet = true; m.vy *= 0.35; this.g.fx?.('splash', [_p.x, y, _p.z], { scale: 0.9 * Math.min(2, F.o.pieces ?? 1.6) }) } const depth = y !== undefined && m.wet ? y - _p.y : 0, size = 1 - smooth(m.long * 0.75, m.long, m.t) * 0.999
        if (m.t > m.long || depth > 5) { this.put(p, NONE); now.delete(p); continue } _t.setFromAxisAngle(_s.copy(m.spin).normalize(), m.spin.length() * k); _q.multiply(_t); _m.compose(_p, _q, _s.setScalar(size)).premultiply(_inv.copy(F._ob.matrixWorld).invert()); this.put(p, _m); this.say(p, 0.5 * (1 - smooth(0, 0.5, m.t)), 0.9, 0)
      } else if (m.how === 'leave') { const u = clamp(m.t / m.long); if (u >= 1) { this.put(p, NONE); now.delete(p) } else this.put(p, this.rest(p, 0.25 * Math.sin(u * 3), 1 - u * u))
      } else if (m.how === 'rise') { const u = clamp(m.t / m.long), k = EASES.back(u); this.rest(p, (k - 1) * 1.5, 0.35 + 0.65 * Math.min(1.06, k)); this.put(p, _m); this.say(p, 0, 0, 0.45 * (1 - u)); if (u >= 1) { this.put(p, this.rest(p)); this.say(p, 0, p.wear, 0); now.delete(p) } }
      else { this.put(p, this.rest(p)); this.say(p, 0, p.wear, 0); if (p.wear <= 0 && p.state === 'firm') now.delete(p) }
    }
  }
  dispose() { this.stop(); for (const G of this.groups) for (const m of G.meshes) { m.removeFromParent(); m.dispose() } this.mat?.dispose(); this.groups = [] }
}
