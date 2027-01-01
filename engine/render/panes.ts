// Panes: flat things that show the scene as another eye sees it. A mirror, the screen of a camera, one end of a portal. For whoever looks at a pane there is a glimpse: the picture that an eye of its own takes of the scene, of just
// that part of the display which the pane covers, and just as fine as it is seen there. Every shader finds its place in it by where a point of the pane was when the picture was taken, so an older one still lies right.
// Each has its own rate, and at most two are painted in one picture of the game: all that somebody can see take turns, those that fill more of the display more often, and nobody waits longer than about a second. What a pane shows in the picture of another pane is the picture before: so two that face each other go on and on.
import { type BufferGeometry, Color, Matrix4, Mesh, type Object3D, PerspectiveCamera, Plane, Vector2, Vector3, Vector4 } from 'three'
import type { Entity } from '../core/entity'
import type { Game } from '../game'
import { clamp } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import type { Sheet } from '../gpu/pictures'
import { Shader } from '../gpu/shader'
import type { CameraRig } from './camera'
import { Eye } from './eyes'
import { effect } from './passes'

const FACE = /* wgsl */`#include object, air, shade, noise, maths
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { at: vec3f, uv: vec2f }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.at = place(thing(in.slot), in.position); v.uv = in.uv; v.clip = g.viewProj * vec4f(v.at, 1); return v; }
/// What another eye saw through this point of the pane. When the picture was taken that eye was elsewhere, if only by a step: what it shows lies some metres behind the pane, and moves on in it as one goes by.
fn seen(at: vec3f) -> vec3f { let q = m.look * vec4f(at + normalize(at - g.eye) * m.deep, 1); return textureSampleLevel(picture, pictureS, vec2f(q.x, -q.y) / q.w * 0.5 + 0.5, 0).rgb; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let far = min(v.uv, 1.0 - v.uv) * m.size.xy; let edge = min(far.x, far.y); let to = normalize(g.eye - v.at); var c = vec3f(0); // metres to the rim
#if !SCREEN
  let px = min(fwidth(v.uv) * m.grain, vec2f(0.5)); let within = (clamp(v.uv, px, 1.0 - px) - v.uv) * m.size.xy; let there = v.at + m.right * within.x + m.up * within.y; // a pixel at the rim would be mixed with one of what lies beside the opening
#endif
#if GLASS
  // Old silver comes off in spots, from the rim inwards; the rim itself is cut at a slant.
  let slant = smoothstep(0.022, 0.0, edge) * m.size.z; let at = there + (m.right * (v.uv.x - 0.5) + m.up * (v.uv.y - 0.5)) * slant * 0.12;
  let bare = 0.92 - m.age * (0.26 + 0.5 * smoothstep(0.1 + 0.4 * m.age, 0.0, edge)); let spots = smoothstep(bare, bare + 0.14, fbm2(v.uv * m.size.xy * 9.0 + 3.7, 4)) * step(0.001, m.age); let veil = m.age * (0.25 + 0.75 * fbm2(v.uv * m.size.xy * 2.3 + 11.0, 3));
  if (m.on > 0.5) { c = seen(at); } else { c = mirror(reflect(-to, m.front), 0.02); }
  c *= m.tint * (1.0 - 0.75 * slant * 0.4); c = mix(c, vec3f(dot(c, vec3f(0.3, 0.59, 0.11))) * vec3f(1.0, 0.94, 0.8) * 0.75, veil * 0.6); c *= 1.0 - 0.9 * spots; c += ambient(m.front) * vec3f(0.5, 0.45, 0.36) * (veil * 0.05 + spots * 0.05);
#elif SCREEN
  let line = v.uv.y * m.lines; if (m.on > 0.5) { c = seen(v.at) * m.gain; } else if (m.on < -0.5) { return vec4f(through(vec3f(0.86, 0.83, 0.76) * (ambient(m.front) + 0.05) * 0.8, v.at), 1); /* paper */ } let grey = dot(c, vec3f(0.3, 0.59, 0.11)); c = mix(c, (1.0 - exp(-1.6 * grey)) * 0.85 * m.tint, m.plain.x);
  let rest = fract(line) - 0.5; c *= 1.0 - m.plain.y * (0.22 + 0.2 * step(0.0, rest)); c += m.plain.z * (hash21(floor(vec2f(v.uv.x * m.lines * m.size.x / m.size.y, line)) + fract(g.time * 7.3) * 91.0) - 0.4) * (0.05 + c * 0.5); // lines and noise of a cheap camera
  let q = v.uv * 2.0 - 1.0; c = max(c, vec3f(0)) * (1.0 - 0.28 * dot(q * q, q * q)); c += mirror(reflect(-to, m.front), 0.12) * 0.035;
#else
  if (m.on > 0.5) { c = seen(there); } else { let q = (v.uv - 0.5) * m.size.xy; let r = length(q); let a = atan2(q.y, q.x) + 1.6 / (r + 0.4) - g.time * 0.5; c = m.tint * (0.05 + 0.5 * pow2(fbm2(vec2f(cos(a), sin(a)) * 1.4 + r * 2.0 - g.time * 0.2, 4))); }
#endif
  return vec4f(through(c, v.at), $SOLID); // 0: a hole, which keeps no light away from what stands beside it (seen.ts)
}`

/** What a pane is: silver shows what stands before it, a screen what a camera sees, a door what lies behind its other end. */
export type PaneKind = 'glass' | 'screen' | 'door'
/** So many of them are looked at in one picture of the game at most, those whose turn it is; the others show what they showed last. */
const MOST = { low: 3, medium: 5, high: 8, ultra: 8 }
/** So many of them are painted anew in one picture of the game. */
const EACH = { low: 1, medium: 1, high: 2, ultra: 2 }
/** How fine: pixels for each pixel of the display. */
const FINE = { low: 0.5, medium: 0.75, high: 1, ultra: 1 }
/** Mirrors and doors that cover more of the display than this show the light in the air of their room, as all else does. */
const AIRY = 0.012
/** Pictures of the game after which nobody has seen it any more until it rests. One ray may pass by a leaf or meet a post. */
const PATIENCE = 4
/** Seconds after which a picture is old: then it comes before every other, a door right before one's eyes among them. */
const LONG = 0.8
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), _v = new Vector3(), _m = new Matrix4(), _n = new Matrix4(), TURN = new Matrix4().makeRotationY(Math.PI), FLIP = new Matrix4().makeScale(-1, 1, 1), BACK = new Matrix4().makeScale(1, 1, -1)
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, ROUND = [[0, 0], [-0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [0, 0.85], [0, -0.85], [0.85, 0], [-0.85, 0]] as const

/** The picture that a pane shows to one eye. */
export class Glimpse {
  /** The eye that takes it. */ readonly eye: Eye; sheet?: Sheet; private spare?: Sheet; /** Where a point of the pane lies in it. */ readonly look = new Matrix4()
  /** When it was painted last, in seconds of the display; -1 never. */ at = -1; /** The share of the display that it covers now. */ share = 0; /** The part of the lens in which the pane is seen now: left, top, right, bottom, 0 to 1. */ readonly need = new Vector4()
  /** Metres behind the pane at which most of what it shows lies. */ deep = 0; /** Draw calls of its last picture. */ calls = 0; /** So many times in a row nobody could see it. */ missed = 0; /** How much it matters that it is painted now: Panes.claim. */ due = 0; /** Those that other panes show in it. */ readonly within = new Map<Pane, Glimpse>()
  constructor(readonly pane: Pane, readonly by: Eye | undefined, /** The glimpse in which it is seen, if it is not the picture of a player. */ readonly of?: Glimpse) { this.eye = new Eye(new PerspectiveCamera(60, 1, 0.05, 1200), undefined, by); if (!by) this.eye.from.copy(this.eye.at) }
  /** Something to paint on. Its own old picture may be needed meanwhile. */
  canvas(g: Game, w: number, h: number, keep: boolean): Sheet {
    const make = () => { const s = g.render.gpu.pictures.sheet('glimpse', w, h, 'rgba16float'); s.again = () => { this.at = -1 } /* on another card */; return s }, fits = (s?: Sheet) => !!s && s.w === w && s.h === h
    if (keep) { if (!fits(this.spare)) { this.spare?.dispose(); this.spare = make() } return this.spare! } if (!fits(this.sheet)) { this.sheet?.dispose(); this.sheet = make() } return this.sheet!
  }
  /** The new picture is there. */ turn(s: Sheet) { if (s === this.spare) { this.spare = this.sheet; this.sheet = s } }
  end() { this.sheet?.dispose(); this.spare?.dispose(); this.sheet = this.spare = undefined; this.at = -1; for (const w of this.within.values()) w.end(); this.within.clear() }
}

export interface PaneLook { /** Colour of the glass, or of what shines there. */ tint?: Color; /** 0 new to 1 blind with age. */ age?: number; /** Is its rim cut at a slant? */ slant?: boolean; /** Lines of a screen. */ lines?: number; /** An oval. */ round?: boolean }
/** Something flat that shows what another eye sees. Its front is the side to which z points. */
export class Pane {
  readonly mesh: Mesh<BufferGeometry, Shader>; /** Metres from side to side and from foot to top. */ readonly size = new Vector2(1, 1); /** Its middle in the world, turned as it is: x to the right for whoever stands before it, z towards them. */ readonly frame = new Matrix4()
  readonly at = new Vector3(); readonly front = new Vector3(0, 0, 1); readonly right = new Vector3(1, 0, 0); readonly up = new Vector3(0, 1, 0); /** An oval. */ readonly round: boolean
  /** Pixels for each pixel of the display. */ fine = 1; /** Seconds between two pictures; 0: as often as it needs, by its size; Infinity: one, and that stays. */ every = 0; /** Its picture is wanted in this moment, whether anybody sees it or not. */ now = false; /** Show nothing. */ on = true; /** Blank paper until its picture is asked for. */ blank = false
  /** Where one comes out who goes in: for a portal. */ exit?: Pane; /** What a screen shows: a camera of its own, and how many pixels high that is taken. */ camera?: { three: PerspectiveCamera; high: number; rig?: CameraRig; /** Metres that a lamp beside its lens reaches whose light nobody else sees: infrared. */ lamp?: number }
  /** Its own rim, which whoever looks out of it does not see. */ rim?: Object3D; /** Whom only this one shows, and whom it does not show. */ readonly only = new Set<Entity>(); readonly not = new Set<Entity>(); /** Whom only this one shows has a body all the same. */ solid = false; /** Whoever its camera sits in: it would see him from within. */ own?: Entity
  /** Left and right turned round. */ flip = false; readonly glimpses = new Map<Eye | undefined, Glimpse>()
  /** What a screen shows, for materials: as colours, not as light. */ private skin?: { sheet: Sheet; paint: Shader }; /** The last picture in which one of them was drawn. */ worn = -9
  constructor(readonly g: Game, readonly kind: PaneKind, shape: BufferGeometry, private readonly place: Matrix4, w: number, h: number, o: PaneLook = {}) {
    this.round = !!o.round; this.size.set(w, h); this.mesh = new Mesh(shape, new Shader({ name: `pane, ${kind}`, code: FACE, flags: { GLASS: kind === 'glass', SCREEN: kind === 'screen', SOLID: kind === 'screen' ? '1.0' : '0.0' }, uniforms: {
      picture: { value: null }, look: { value: new Matrix4() }, deep: { value: 0 }, /** Pixels of the display that one of the picture covers. */ grain: { value: 1 }, on: { value: 0 }, size: { value: new Vector3(w, h, o.slant ? 1 : 0) }, front: { value: this.front }, right: { value: this.right }, up: { value: this.up }, tint: { value: o.tint?.clone() ?? new Color(1, 1, 1) },
      age: { value: o.age ?? 0 }, gain: { value: 1 }, lines: { value: o.lines ?? 240 }, /** How grey, how strong its lines, how much noise. */ plain: { value: new Vector3() },
    } })); this.mesh.name = 'pane'; this.mesh.castShadow = false; this.mesh.userData.noCollide = true
  }
  /** Where it is now. */
  settle() {
    this.mesh.updateWorldMatrix(true, false); this.frame.multiplyMatrices(this.mesh.matrixWorld, this.place); const e = this.frame.elements, U = this.mesh.material.uniforms; X.set(e[0], e[1], e[2]); Y.set(e[4], e[5], e[6]); Z.crossVectors(X, Y)
    U.size.value.x = this.size.x * X.length(); U.size.value.y = this.size.y * Y.length(); X.normalize(); Z.normalize(); Y.crossVectors(Z, X); this.at.setFromMatrixPosition(this.frame); this.frame.makeBasis(X, Y, Z).setPosition(this.at); this.front.copy(Z); this.right.copy(X); this.up.copy(Y)
  }
  /** Its middle and sides as whatever carries it has them, or the world: put together from the steps between the two, so it is the same on every machine wherever that is drawn now. */
  within(top?: Object3D): Matrix4 { const M = this.place.clone(); for (let o: Object3D | null = this.mesh; o && o !== top; o = o.parent) { if (o.matrixAutoUpdate) o.updateMatrix(); M.premultiply(o.matrix) } return M }
  /** Colour of the glass, and how blind it is. */ get tint(): Color { return this.mesh.material.uniforms.tint.value } get age(): number { return this.mesh.material.uniforms.age.value } set age(v: number) { this.mesh.material.uniforms.age.value = v }
  /** Its true size, however the thing is scaled that carries it. */ get wide(): number { return this.mesh.material.uniforms.size.value.x } get tall(): number { return this.mesh.material.uniforms.size.value.y }
  /** Takes the world before it to where it is seen behind it: for a mirror turned inside out, for a portal behind its other end. */
  way(to: Matrix4): Matrix4 { const X = this.exit; return X ? to.copy(X.frame).multiply(TURN).multiply(_n.copy(this.frame).invert()) : to.copy(this.frame).multiply(BACK).multiply(_n.copy(this.frame).invert()) }
  /** A picture for materials of others, of what a screen shows. It says when somebody wears it. */
  wear(): Sheet {
    if (this.skin) return this.skin.sheet; const { gpu } = this.g.render, { three, high } = this.camera!, sheet = gpu.pictures.sheet('view', Math.round(high * three.aspect), high, 'rgba8unorm-srgb'); sheet.userData.whole = true; let pic = sheet.card; Object.defineProperty(sheet, 'card', { get: () => { this.worn = gpu.frame; return pic }, set: (v) => { pic = v } })
    this.skin = { sheet, paint: effect('view', /* wgsl */`fn paint(uv: vec2f, px: vec2f) -> vec4f { let c = textureSampleLevel(tMap, tMapS, vec2f(select(uv.x, 1.0 - uv.x, m.flip > 0.5), 1.0 - uv.y), 0).rgb * m.gain; /* a picture of a material begins at its foot */ return vec4f(c / (1.0 + max(c.r, max(c.g, c.b)) * 0.35), 1); }`, { tMap: { value: null }, gain: { value: 1 }, flip: { value: 0 } }) }; return sheet
  }
  /** It has a new picture. */
  taken(s: Glimpse) { const { skin: k } = this; if (!k || !s.sheet) return; const U = k.paint.uniforms; U.tMap.value = s.sheet; U.gain.value = this.mesh.material.uniforms.gain.value; U.flip.value = this.flip ? 1 : 0; this.g.render.pipeline.paint(k.paint, k.sheet) }
  /** Shows a glimpse, or what it is when there is none. A screen shows its whole picture from rim to rim, wherever it is carried. lent: the picture was taken for somebody else. */
  show(s?: Glimpse, lent = false) { const U = this.mesh.material.uniforms, on = this.on && !this.blank && (this.kind !== 'door' || !!this.exit) && !!s?.sheet && s.at >= 0; U.on.value = on ? 1 : this.blank ? -1 : 0; U.picture.value = on ? s!.sheet : null; if (!on) return; if (this.camera) U.look.value.makeScale((this.flip ? -2 : 2) / this.wide, 2 / this.tall, 1).multiply(_n.copy(this.frame).invert()); else U.look.value.copy(s!.look); U.deep.value = this.camera || lent ? 0 : s!.deep; U.grain.value = s!.eye.coarse / (s!.by?.coarse ?? 1) }
  dispose() { this.skin?.sheet.dispose(); this.skin?.paint.dispose(); for (const s of this.glimpses.values()) s.end(); this.glimpses.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** All panes of a scene: finds out who can be seen from where, says so to all that decide what is drawn, and has their pictures painted. */
export class Panes {
  readonly all: Pane[] = []; /** Those that are looked at in this picture. */ readonly on: Glimpse[] = []; /** All that somebody who plays can see, and those of them whose turn it is. */ private readonly seen: Glimpse[] = []; private readonly next = new Set<Glimpse>(); /** Their eyes. */ readonly eyes: Eye[] = []; private time = 0; private count = 0; /** So many were painted for the last picture of the game, with so many draw calls. */ painted = 0; private drawn = 0
  constructor(readonly g: Game) {}
  add(p: Pane): Pane { this.all.push(p); if (p.kind !== 'screen') void this.g.render.pipeline.outlets /* asked for ahead: a torch may shine into it */; return p }
  remove(p: Pane) { const i = this.all.indexOf(p); if (i >= 0) this.all.splice(i, 1); p.dispose(); for (const q of this.all) if (q.exit === p) q.exit = undefined }
  clear() { for (const p of this.all.splice(0)) p.dispose(); this.on.length = this.eyes.length = this.seen.length = 0; this.next.clear() }
  private get name() { return this.g.render.quality.name as keyof typeof MOST }
  /** Who is looked at. The cameras of those who play are where they will be in this picture, or nearly: then it is asked once more. fresh: a new picture of the game begins. */
  look(own: readonly Eye[], rects: readonly (readonly number[])[], fresh = false): readonly Eye[] {
    const { on, eyes, all, seen } = this; on.length = eyes.length = seen.length = 0; if (!all.length) return eyes; if (fresh) this.count++; const { g } = this, R = g.render, pr = R.canvas.width / Math.max(1, R.width)
    for (const p of all) p.settle()
    for (const p of all) if (!this.there(p)) continue; else if (p.camera) { if (this.wants(p, own, fresh)) this.screen(p, pr) } else if (p.exit || p.kind === 'glass') own.forEach((e, i) => this.enter(p, e, undefined, rects[i][2] * pr, rects[i][3] * pr, fresh))
    // All that are seen take turns, and who looks is settled when the picture begins: an eye that comes later would have the whole scene laid out once more.
    const { next } = this, hold = !!this.g.tool.hold, by = (l: Glimpse[]) => { for (const s of l) s.due = this.claim(s, hold) + (!fresh && next.has(s) ? 1e3 : 0); return l.sort((a, b) => b.due - a.due || b.share - a.share) }; seen.push(...on); by(on).length = Math.min(on.length, hold ? MOST.ultra /* for a picture that is taken all of them are painted */ : MOST[this.name] ?? 8); for (const s of on) this.aim(s)
    // What a pane shows in the picture of another: as large as it is there. Only a few get a picture of their own, all others show an older one of the same pane.
    { const n = on.length, strong = /high|ultra/.test(this.name); for (const s of on.slice()) if (s.share > 0.04 && !s.pane.camera) for (const p of all) if (p !== (s.pane.exit ?? s.pane) && !p.camera && (p.exit || p.kind === 'glass') && this.there(p)) this.enter(p, s.eye, s, s.eye.three.view!.fullWidth, s.eye.three.view!.fullHeight); for (const s of by(on.splice(n)).slice(0, strong ? Math.max(0, MOST.high - n) : 2)) { this.aim(s); on.push(s) } }
    if (fresh) { next.clear(); for (const s of on) next.add(s) }
    for (const s of on) eyes.push(s.eye); return eyes
  }
  /** Is it in the scene? What carries it may have been taken away, or hidden. One without a place is only worn. */
  there({ mesh, exit }: Pane): boolean { if (!mesh.parent) return true; let o: Object3D | null = mesh; for (; o; o = o.parent) if (o === this.g.scene) return !exit || !!exit.mesh.parent; else if (!o.visible && o !== mesh) return false; return false }
  /** The screen of a camera is wanted when somebody sees one, or wears what it shows. */
  private wants(p: Pane, own: readonly Eye[], fresh: boolean): boolean {
    const s = this.glimpse(p, undefined); if (p.blank && !p.now) return false; s.share = p.now ? 1 : p.worn >= this.g.render.gpu.frame - 60 ? 0.05 : 0; if (!p.on) return false
    if (p.mesh.parent) for (const e of own) { const r = this.part(p, e); if (r && this.unhidden(s, e, fresh)) s.share = Math.max(s.share, (r.z - r.x) * (r.w - r.y)) } return s.share > 0
  }
  private glimpse(p: Pane, by: Eye | undefined, of?: Glimpse): Glimpse { const l = of ? of.within : p.glimpses, k = of ? p : by; let s = (l as Map<unknown, Glimpse>).get(k); if (!s) (l as Map<unknown, Glimpse>).set(k, s = new Glimpse(p, by, of)); return s }
  private readonly box = new Vector4()
  /** The part of an eye's lens that a pane covers, or nothing: left, top, right, bottom, 0 to 1. */
  private part(p: Pane, e: Eye, r = this.box): Vector4 | undefined {
    if (!e.sees(p.at.x, p.at.y, p.at.z, Math.hypot(p.wide, p.tall) / 2) || _v.copy(e.at).sub(p.at).dot(p.front) < 0.004) return; const V = e.three.matrixWorldInverse, k = 1 / Math.tan(e.three.fov * Math.PI / 360), a = k / e.three.aspect, near = Math.min(0.02, e.three.near / 2); r.set(1, 1, 0, 0); let last: Vector3 | undefined
    const put = (q: Vector3) => { const x = 0.5 + 0.5 * a * q.x / -q.z, y = 0.5 - 0.5 * k * q.y / -q.z; r.x = Math.min(r.x, x); r.y = Math.min(r.y, y); r.z = Math.max(r.z, x); r.w = Math.max(r.w, y) }
    for (let i = 0; i <= 4; i++) { const [x, y] = CORNERS[i % 4], q = CUT[i % 2].set(x * p.wide / 2, y * p.tall / 2, 0).applyMatrix4(p.frame).applyMatrix4(V); if (last && (q.z < -near) !== (last.z < -near)) put(_v.lerpVectors(last, q, (-near - last.z) / (q.z - last.z))); if (q.z < -near) put(q); last = q }
    r.set(clamp(r.x), clamp(r.y), clamp(r.z), clamp(r.w)); return r.z - r.x > 0.003 && r.w - r.y > 0.003 ? r : undefined
  }
  /** Is there a way for light from it to an eye? Now and then some lines of sight say so. */
  private unhidden(s: Glimpse, e: Eye, fresh: boolean): boolean {
    if (fresh && (s.missed || (this.count + s.pane.at.x * 7 | 0) % 6 === 0)) {
      const { pane: p } = s, P = this.g.physics; let sees = false; for (let i = 0; i < (s.missed ? 5 : 3) && !sees; i++) { const [x, y] = ROUND[(this.count * 3 + i) % ROUND.length], to = _v.set(x * p.wide / 2, y * p.tall / 2, 0.06).applyMatrix4(p.frame).sub(e.at), far = to.length(); sees = far < 0.3 || P.room(e.at, to.divideScalar(far), 0.01, far - 0.05) > far - 0.12 }
      s.missed = sees ? 0 : s.missed + 1
    } return s.missed < (this.g.tool.hold ? 40 : PATIENCE)
  }
  /** A camera of its own takes a picture for a screen. */
  private screen(p: Pane, pr: number) { const s = this.glimpse(p, undefined), { three, high, rig } = p.camera!; s.need.set(0, 0, 1, 1); s.eye.led = rig; s.eye.coarse = Math.max(1, this.g.render.height * pr / high); this.lens(s, three, Math.round(high * three.aspect), high); this.on.push(s) }
  /** Somebody sees a pane: their eye, the glimpse in which that is, and the pixels of the whole lens. */
  private enter(p: Pane, e: Eye, of: Glimpse | undefined, w: number, h: number, fresh = false) {
    if (!p.on) return; const r = this.part(p, e); if (!r) return; if (of) { const { offsetX: x, offsetY: y, width: a, height: b } = e.three.view!; r.set(Math.max(r.x, x / w), Math.max(r.y, y / h), Math.min(r.z, (x + a) / w), Math.min(r.w, (y + b) / h)) }
    const share = (r.z - r.x) * (r.w - r.y); if (r.z <= r.x || (r.w - r.y) * h < (of ? 40 : 6)) return; const s = this.glimpse(p, e, of); s.need.copy(r); if (!of && !this.unhidden(s, e, fresh)) return
    const k = of ? 0.75 : (FINE[this.name] ?? 1) * p.fine; s.share = share; s.eye.coarse = e.coarse / k; this.lens(s, e.three, w * k, h * k); this.on.push(s)
  }
  /** The same lens as that of a camera, in a picture of so many pixels. */
  private lens({ eye: { three: c } }: Glimpse, like: PerspectiveCamera, w: number, h: number) { c.fov = like.fov; c.aspect = like.aspect; c.near = 0.05; c.far = like.far; c.layers.mask = like.layers.mask; c.view ??= { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 }; c.view.fullWidth = w; c.view.fullHeight = h }
  /** Puts the eye of a glimpse where it belongs, and has it look at no more than what is needed of it. */
  private aim(s: Glimpse) {
    const { pane: p, eye, by, need } = s, c = eye.three, V = c.view!, { fullWidth: W, fullHeight: H } = V; if (p.camera) { p.camera.three.updateMatrixWorld(); _m.copy(p.camera.three.matrixWorld) } else { p.way(_m).multiply(by!.three.matrixWorld); if (!p.exit) _m.multiply(FLIP) } _m.decompose(c.position, c.quaternion, _v)
    // A little more than needed: what turns into sight next is there already. In steps, so that the picture keeps its size while somebody walks.
    const step = (from: number, to: number, all: number, was = 0) => { const want = (to - from) * all * 1.12 + 24, by = want < 512 ? 64 : want < 1024 ? 128 : 256, most = Math.ceil(all / 64) * 64; let n = Math.min(most, Math.ceil(want / by) * by); if (was >= n && was <= n + by && was <= most) n = was; return [clamp((from + to) / 2 * all, n / 2, Math.max(n / 2, all - n / 2)) - n / 2, n] }
    const turned = !p.camera && !p.exit /* in a mirror left is right */, [x, w] = p.camera ? [0, W] : turned ? step(1 - need.z, 1 - need.x, W, s.sheet?.w) : step(need.x, need.z, W, s.sheet?.w), [y, h] = p.camera ? [0, H] : step(need.y, need.w, H, s.sheet?.h)
    V.enabled = true; V.offsetX = x; V.offsetY = y; V.width = w; V.height = h; c.updateProjectionMatrix(); eye.high = H / Math.max(1e-3, this.g.render.canvas.width / Math.max(1, this.g.render.width))
    if (p.camera) eye.from.copy(c.position); else { const out = p.exit ?? p; eye.cut ??= new Plane(); eye.cut.setFromNormalAndCoplanarPoint(out.front, out.at); eye.from.copy(out.at).addScaledVector(out.front, 0.3) }
  }
  /** The point of a pane that an eye sees at a place of its lens, 0 to 1 from the left and from the top; beside the pane that of its rim. */
  private spot(p: Pane, e: Eye, x: number, y: number, to: Vector3): boolean {
    const k = 1 / Math.tan(e.three.fov * Math.PI / 360), d = X.set((x * 2 - 1) * e.three.aspect / k, (1 - y * 2) / k, -1).transformDirection(e.three.matrixWorld), t = Y.copy(p.at).sub(e.at).dot(p.front) / d.dot(p.front); if (!(t > 0)) return false
    const q = Y.copy(e.at).addScaledVector(d, t).sub(p.at), a = clamp(q.dot(p.right), -p.wide / 2, p.wide / 2), b = clamp(q.dot(p.up), -p.tall / 2, p.tall / 2); to.copy(p.at).addScaledVector(p.right, a).addScaledVector(p.up, b); return true
  }
  /** Does the picture that it has still cover what is seen of it? For a still camera it does; for one that turns it does for a while. */
  private covers(s: Glimpse, e: Eye): boolean {
    if (s.at < 0 || !s.sheet) return false; if (s.pane.camera) return true; const { need: n, pane: p } = s
    for (const [x, y] of [[n.x, n.y], [n.z, n.y], [n.z, n.w], [n.x, n.w]]) { // where the rim of what is seen now lay when it was painted
      if (!this.spot(p, e, x, y, Z)) continue; const q = CLIP.set(Z.x, Z.y, Z.z, 1).applyMatrix4(e.three.matrixWorldInverse).applyMatrix4(e.three.projectionMatrix); if (Math.abs(q.x) > q.w * 1.01 || Math.abs(q.y) > q.w * 1.01) continue /* a corner beside a pane that hangs askew is that of its rim, and that lies outside of the picture */; const d = X.copy(Z).sub(e.at).normalize(), c = CLIP.set(Z.x + d.x * s.deep, Z.y + d.y * s.deep, Z.z + d.z * s.deep, 1).applyMatrix4(s.look); if (Math.abs(c.x) > c.w * 1.002 || Math.abs(c.y) > c.w * 1.002) return false
    } return true
  }
  /** How far behind a pane lies what is seen in it: three lines of sight say so, the near ones more than the far. */
  private depth({ pane: p, by, need: n, eye }: Glimpse): number {
    let sum = 0; p.way(_m); for (const [x, y] of [[0.5, 0.45], [0.2, 0.75], [0.8, 0.75]]) { if (!this.spot(p, by!, n.x + (n.z - n.x) * x, n.y + (n.w - n.y) * y, Z)) return 0; Z.applyMatrix4(_m); const to = Y.copy(Z).sub(eye.three.position).normalize(); sum += 1 / (0.3 + this.g.physics.room(Z.addScaledVector(to, 0.05), to, 0.02, 60)) } return 3 / sum
  }
  /** Seconds between two pictures of it, by how much of the display it covers. A small one in the picture of another costs as much as a large one, and nobody looks at it for long: weak devices paint it once a second. */
  private pace(s: Glimpse) { return s.pane.every || (s.of ? !/high|ultra/.test(this.name) ? 1 : s.share > 0.02 ? 1 / 16 : 1 / 4 : s.share > 0.06 ? 0 : s.share > 0.01 ? 1 / 32 : 1 / 16) }
  /** Is somebody about to walk through it? 1: it fills more than half of what he sees, or he stands right before it. */
  private nears({ pane: p, by, share }: Glimpse): number {
    if (!p.exit) return 0; const large = clamp(share * 2.5 - 0.4), who = (by?.rig?.target as Entity | undefined)?.pos; if (!who) return large; _v.copy(who as Vector3).sub(p.at)
    return Math.max(large, clamp((2 - Math.hypot(Math.max(0, Math.abs(_v.dot(p.right)) - p.wide / 2), Math.max(0, Math.abs(_v.dot(p.up)) - p.tall / 2), _v.dot(p.front))) / 1.3))
  }
  /**
   * How much it matters that it is painted now; 0: not yet. First comes what has no picture at all, then what shows less than is seen of it. After that the door that somebody is about to walk through, nearly each time, and all others the sooner the more of the display they fill
   * and the longer they have waited: so none has to wait for ever, and whoever has waited LONG comes before that door as well.
   */
  private claim(s: Glimpse, all: boolean): number {
    const { pane: p, by, share, of } = s, old = this.time - s.at, none = s.at < 0 || p.now, bare = !of && !!by && !this.covers(s, by), near = of ? 0 : this.nears(s)
    if (!none && !bare && !(all && p.every < Infinity) && old < (near > 0.5 || this.free && !of && !p.camera && share > 0.006 ? p.every : this.pace(s)) - 1e-3) return 0
    return (none && !of ? 40 : 0) + (bare ? 20 : 0) + (old > LONG ? 3 : 0) + 1.6 * near + (0.02 + share) * (1 + Math.min(300, old * 30)) * (of ? 0.3 : 1)
  }
  /** Milliseconds that a picture of those who play takes the card, and one of a pane this thread, on the mean. */ private work = 0; private toll = 0; /** The card says that it has time left. */ private free = false
  /** Has those painted whose turn it is, before the pictures of those who play. all: everything, however long it takes, for a tool that wants one picture. */
  paint(dt: number, all: boolean) {
    this.painted = this.drawn = 0; if (!this.all.length) return; this.time += dt; this.next.clear(); const R = this.g.render, most = EACH[this.name] ?? 2
    // Where the card says that it has time left, mirrors and doors get a picture each time, so that the world in them moves as smoothly as that around them; where it has none, or does not say, they take turns.
    this.work += (R.gpu.time * R.eyes.own.length - this.work) * (this.work ? 0.05 : 1); let left = this.work ? Math.min(12, 750 / Math.max(30, R.fps)) - this.work : 0, long = 4; this.free = left > this.work * 0.3
    const due = this.on.filter((s) => (s.due = this.claim(s, all)) > 0); if (!due.length) return
    const some = all ? due : due.sort((a, b) => b.due - a.due).filter((s, i) => { if (i >= most && (s.of || s.pane.camera)) return false; left -= this.work * (0.25 + s.share); long -= this.toll; return i < most || left > 0 && long > 0 })
    for (const s of some.sort((a, b) => +!!b.of - +!!a.of)) { const at = performance.now(); this.take(s); this.toll += (performance.now() - at - this.toll) * 0.1 }
  }
  /** What they cost: how many are looked at, the draw calls of the last picture for them; and those of a picture while a game runs, on the mean and at most, where they take turns. A tool that holds the time has all of them painted each time. */
  get load(): { count: number; calls: number; mean: number; most: number } {
    const each = EACH[this.name] ?? 2, l = [...new Set([...this.seen, ...this.on])].filter((s) => s.calls && s.pane.every < Infinity), turns = l.map((s) => Math.min(1, 1 / 60 / Math.max(1 / 60, this.pace(s)))), k = Math.min(1, each / Math.max(1e-6, turns.reduce((a, b) => a + b, 0)))
    return { count: l.length, calls: this.drawn, mean: Math.round(l.reduce((n, s, i) => n + s.calls * turns[i] * k, 0)), most: l.map((s) => s.calls).sort((a, b) => b - a).slice(0, each).reduce((a, b) => a + b, 0) }
  }
  private take(s: Glimpse) {
    const { g } = this, R = g.render, { pipeline: P, gpu } = R, { pane: p, eye } = s, c = eye.three, { width: w, height: h } = c.view!, out = p.exit ?? p, self = (!!p.exit || !!p.camera) && this.inside(p, s) === s && (!!p.camera && !p.mesh.parent || !!this.part(p, eye)), sheet = s.canvas(g, w, h, self)
    const G = GLOBALS, fog = G.gFog.value, start = fog.w, held = [G.gGap, G.gHole, G.gEyeLight, G.gEyeLightAt].map((u) => [u.value, u.value.clone()] as const), was = out.mesh.visible; g.emit('view', eye, eye); if (!p.camera) out.mesh.visible = false; const rim = p.exit?.rim, had = rim?.visible; if (rim) rim.visible = false; for (const q of this.all) { const x = this.inside(q, s); q.show(x === s && !self ? undefined /* nobody paints on what he looks at */ : x, x?.of !== s) } this.cast(p); if (p.exit && eye.root?.rig?.apart) this.sight(eye.root.rig.target as Entity, false) /* through the hole into which he falls he does not see himself standing there: nobody goes before his own eyes */
    G.gGap.value.w = G.gHole.value.w = 0; if (p.camera) { const { lamp = 0 } = p.camera; G.gEyeLight.value.set(8, 8, 8, lamp); G.gEyeLightAt.value.copy(eye.at) } else { if (eye.root) R.eyeLight(eye.root); else G.gEyeLight.value.set(0, 0, 0, 0); if (p.exit) G.gEyeLightAt.value.applyMatrix4(p.way(_m)); fog.w = Math.max(fog.w, eye.at.distanceTo(out.at)) } // the air before the glass counts where the glass is seen
    P.glimpse(g.scene, c, sheet, eye.cut, !p.camera && s.share > AIRY); R.spent(gpu.shown); s.calls = gpu.shown.calls; this.drawn += s.calls; out.mesh.visible = was; if (rim) rim.visible = had!; fog.w = start; for (const [v, old] of held) v.copy(old as any)
    s.turn(sheet); p.blank = false; if (!p.camera) s.deep = this.depth(s); s.at = this.time; p.now = false; this.painted++; if (p.camera) p.taken(s); else s.look.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(p.way(_m))
  }
  /** What a pane shows in a glimpse, or to a player: its own picture for that eye, as long as that is renewed, or one of the same pane from the glimpse in which this one is seen. */
  private inside(p: Pane, s?: Glimpse): Glimpse | undefined { if (p.camera) return p.glimpses.get(undefined); if (!s) return; const own = s.within.get(p); if (own && own.at >= 0 && this.time - own.at < Math.max(2, p.every * 2)) return own; for (let q: Glimpse | undefined = s; q; q = q.of) if (q.pane === p && q.at >= 0) return q; const root = s.eye.root, r = root && p.glimpses.get(root); return r && r.at >= 0 ? r : undefined }
  /** Says to every pane what it shows in the picture of somebody who plays, and who is seen in it. */
  viewed(e: Eye) { if (!this.all.length) return; for (const p of this.all) p.show(p.camera ? p.glimpses.get(undefined) : p.glimpses.get(e)); this.cast() }
  private readonly hid = new Map<Entity, boolean>()
  /** Who is there in the picture of a pane, or of a player: some are only seen in a mirror, some never. */
  private cast(by?: Pane) {
    this.reveal(); for (const p of this.all) for (const e of p.only) if (!by?.only.has(e)) this.sight(e, false); if (by) { for (const e of by.not) this.sight(e, false); if (by.own && !by.only.has(by.own)) this.sight(by.own, false) }
  }
  private sight(e: Entity, on: boolean) { if (this.hid.has(e)) return; const { herd } = this.g, row = (e as any)._row as number | undefined, r = row !== undefined && row >= 0; this.hid.set(e, r ? herd.mesh.getVisibleAt(row!) : e._ob.visible); if (r) herd.mesh.setVisibleAt(row!, on); else e._ob.visible = on }
  /** Everybody is as they were. */
  reveal() { const { herd } = this.g; for (const [e, was] of this.hid) { const row = (e as any)._row as number | undefined; if (row !== undefined && row >= 0) herd.mesh.setVisibleAt(row, was); else e._ob.visible = was } this.hid.clear() }
}
const CUT = [new Vector3(), new Vector3()], CLIP = new Vector4()
