// Whoever goes where a recording leads: the ghost of a best run, somebody far away, the figures of a replay. It is a picture only: no entity, no body, nobody
// meets it, and nothing in the rules knows of it. So one machine may show it and another not.
import { Color, Mesh, Object3D, Vector4 } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Game } from '../game'
import { Entity, unnumbered } from '../core/entity'
import { fail, guard } from '../core/errors'
import { clamp, toColor, type Tint } from '../core/math'
import { Animator } from '../char/anim'
import { Character, POSES } from '../char/character'
import { Creature } from '../char/creature'
import { Hero } from '../char/hero'
import { Lively } from '../char/lively'
import { seeThrough } from '../char/merge'
import { Shader } from '../gpu/shader'
import { GLASS } from '../render/pipeline'
import { Actor } from './actor'
import { figure, type Figure } from './figure'
import { DOING, moment, type Moment, type Recording } from './record'
import { Vehicle } from './vehicle'

export interface ShadeOptions {
  /** What it looks like: an entity to copy, a kind of creature, a library name, a g.model. Default: whoever was recorded, while they are here. */
  like?: Figure
  /** Its colour, seen through. Default a light blue. false: solid, in the colours of the one it copies. */
  color?: Tint | false
  /** The clock it goes by, in seconds of the recording: () => race.time. Default: one of its own, from now on. */
  time?: () => number
  /** Begins again at its end. Default false: there it fades. */
  loop?: boolean
  /** For a recording that is still growing, as of somebody far away: it is shown this many seconds behind the newest entry, so that it moves smoothly though messages come unevenly. 0.2 suits most lines. */
  late?: number
}
/** A copy to look at: what is drawn, and how it moves with a moment of the recording. */
interface Copy { root: Object3D; show?(dt: number, m: Moment, s: Shade): void }

/** Everything of a model that is drawn, without the plainer copies and shadows that only the living need. */
function plain(model: Object3D): Object3D {
  const drop: Object3D[] = []; model.traverse((x) => { if (x.name === 'shade' || x.name === 'hidden' || /^level[1-9]|_lod\d$/.test(x.name)) drop.push(x); x.visible = true }); for (const x of drop) x.removeFromParent(); return model
}
/** Somebody as they stand or sit just now. */
const statue = (e: any): Object3D => { if (e instanceof Creature) { const m = e.still(); m.position.set(0, 0, 0); m.quaternion.identity(); return m } if (e instanceof Character) return plain(cloneSkinned(e.model)); return plain(((e as Entity)._alone() ?? e._ob).clone(true)) }
const bare = (o: Object3D) => { o.position.set(0, 0, 0); o.quaternion.identity(); return o }
/** A copy of a craft with whoever sits on it, on the same part of it, so that they go along with that. */
function crewed(model: Object3D, rider: Entity | undefined, copy: () => Object3D): Object3D {
  const ob = rider?._ob, seat = ob?.parent; if (!rider || !ob || !seat) return copy(); seat.remove(ob); const root = copy(), at = new Object3D(); seat.add(ob); let on = model, to = root
  for (let p: Object3D | null = seat; p && p !== model; p = p.parent) { const same = p.name && root.getObjectByName(p.name); if (same) { on = p; to = same; break } }
  ob.updateWorldMatrix(true, false); on.updateWorldMatrix(true, false); at.matrix.copy(on.matrixWorld).invert().multiply(ob.matrixWorld).decompose(at.position, at.quaternion, at.scale); at.scale.setScalar(1); at.name = 'rider'; at.add(statue(rider)); to.add(at); return root
}

/** A copy of whoever it is, that walks, drives or flies as they do. */
function copyOf(g: Game, e: Entity): Copy {
  const x = e as any, lively = (model: Object3D, tall: number) => { const root = new Object3D(), L = new Lively(root, model, tall); root.add(model); return { root, show: (dt: number, m: Moment) => { const doing = DOING[m.n.$doing] ?? (Math.hypot(m.vel.x, m.vel.z) < 0.3 ? 'stand' : 'run'); L.update(dt, { vx: m.vel.x, vy: m.vel.y, vz: m.vel.z, yaw: m.yaw, grounded: ['stand', 'walk', 'run', 'crouch', 'slide', 'rail'].includes(doing), doing, top: x.speed ?? 6, tilt: 0, rate: m.vel.y, flips: 0 }) } } }
  if (e instanceof Actor) { const legs = e.who && copyOf(g, e.who), root = new Object3D(); root.scale.copy(e.scale); root.add(crewed(e.model, e.rider, () => legs?.root ?? e.model.clone(true))); return { root, show: (dt, m, s) => { for (const k in e.n) m.n[k] ??= 0 /* it was recorded before there was such a number */; legs?.show?.(dt, m, s); e._show?.(dt, s) } } }
  if (e instanceof Creature) return lively(statue(e), e.height)
  if (e instanceof Hero) { const c = lively(plain(e.model.clone(true)), e.height / e.scale.y), root = new Object3D(); c.root.scale.copy(e.scale); root.add(c.root); return { ...c, root } }
  if (e instanceof Vehicle) { const L = e.look, body = e._ob.children[0]; return { root: crewed(body, e.rider, () => e.rig.paint ? g.vehicleModel({ kind: e.kind, style: L.style, color: L.color, accent: L.accent, number: L.number, driver: !e.rider && L.driver ? L.driver : false }) : plain(bare(body.clone(true)))) } }
  if (!(e instanceof Character)) return { root: bare(statue(e)) }
  // People walk, run and climb with their own moves: which one follows from what they were doing.
  const model = bare(plain(cloneSkinned(e.model))), anim = new Animator(e.rig, model), mix = new Map<string, number>(), NAMES: Record<string, string> = { stand: 'idle', walk: 'walk', run: 'run', crouch: 'crouch_walk', jump: 'jump', fall: 'fall', swim: 'swim', dash: 'run', dead: 'fall' }
  return { root: model, show(dt, m) {
    const speed = Math.hypot(m.vel.x, m.vel.z), doing = DOING[m.n.$doing] ?? (speed < 0.3 ? 'stand' : 'run'), name = POSES[doing] ?? NAMES[doing] ?? 'run', k = 1 - Math.exp(-14 * dt); if (!mix.has(name)) mix.set(name, mix.size ? 0 : 1); let sum = 0
    for (const [n, v] of mix) { const w = v + ((n === name ? 1 : 0) - v) * k; if (w < 0.004 && n !== name) mix.delete(n); else { mix.set(n, w); sum += w } } anim.base = []; for (const [n, v] of mix) { const clip = e._clip(n); if (clip) anim.base.push({ clip, w: v / sum }) }
    const run = e._clip(name); anim.advance(dt, run?.speed ? clamp(speed / run.speed, 0.5, 1.9) / run.dur : 0); anim.pose()
  } }
}

/** What a ghost wears: a light colour with a stronger rim, seen on snow as well as by night. It is gone where it would fill the picture, and only its nearest side is seen. mesh.paint.tint is its colour and how much of it is there. */
const PALE = seeThrough(new Shader({ name: 'ghost of a run', transparent: true, depthWrite: false, uniforms: { glassDepth: GLASS }, code: /* wgsl */`
#include body, glass
struct Vary { at: vec3f, n: vec3f, @flat look: vec4f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let b = bodyAt(in, o); return Vary(g.viewProj * vec4f(b.at, 1), b.at, b.n, o.tint); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  if (!outermost(v.clip)) { discard; } let to = g.eye - v.at; let far = length(to); let rim = pow(1.0 - abs(dot(normalize(v.n), to / far)), 1.6);
  let lit = 0.72 + 0.4 * clamp(normalize(v.n).y, -0.5, 1.0); return vec4f(mix(v.look.rgb * lit, vec3f(1), rim * 0.2), (0.4 + rim * 0.5) * v.look.a * smoothstep(0.8, 2.6, far));
}` }))

/** Goes the way of a recording: g.ghost(text, { like: sled }). now tells where it is, remove() takes it away. */
export class Shade {
  /** Where it is now. */ readonly now: Moment = moment()
  /** What is drawn. */ readonly object = new Object3D()
  /** Seconds of the recording it has reached. */ time = 0
  private copy: Copy; private tint?: Vector4; private born: number; private seen = 0; private fresh = true; private gone = false; private parts = new Map<string, Object3D>()
  constructor(readonly g: Game, readonly run: Recording, readonly o: ShadeOptions = {}) {
    const like = o.like ?? run.who ?? fail('g.ghost() does not know what it looks like: the recording comes from a text.', "Say whose copy it is: g.ghost(text, { like: sled }), { like: 'crab' } or { like: model }.")
    // Somebody made only to be copied leaves no trace in the rules: another machine may not make them.
    const dice = g.rng.state; this.copy = like instanceof Entity ? copyOf(g, like) : unnumbered(() => { const n = g.entities.length, c = copyOf(g, figure(g, like, 'g.ghost like', { pos: [0, -900, 0] })); for (const q of g.entities.slice(n)) g._remove(q, true); return c }); g.rng.state = dice
    this.born = g.time; this.object.name = 'ghost'; this.object.add(this.copy.root); if (o.color !== false) this.fade(toColor(o.color ?? '#3aaeff', new Color())); this.object.visible = false; g.scene.add(this.object); void g.render.pipeline.foresee([this.object], g.camera.three)
  }
  /** All of it becomes glass of one colour. */
  private fade(c: Color) {
    const tint = this.tint = new Vector4(c.r, c.g, c.b, 0), off: Object3D[] = []
    this.copy.root.traverse((x) => { const m = x as Mesh; if (!m.isMesh || (x as any).isInstancedMesh) { if (m.isMesh || (x as any).isSprite || (x as any).isLight || (x as any).isPoints) off.push(x); return } m.material = PALE; (m as any).paint = { tint }; m.renderOrder = 41; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.layers.set(0); (m as any).onBeforeRender = () => {} }); for (const x of off) x.removeFromParent()
  }
  /** @internal what a camera asks of whom it films */ get _ob() { return this.object } readonly alive = true; is(_tag: string) { return false }
  // What the frame function of an actor asks for: the ghost answers with what was written down.
  get pos() { return this.now.pos } get vel() { return this.now.vel } get quat() { return this.now.quat } get yaw() { return this.now.yaw } get pitch() { return this.now.pitch } get roll() { return this.now.roll } get n() { return this.now.n }
  /** Forward speed in metres per second. */ get speed() { const { vel: v, yaw } = this.now; return v.x * Math.sin(yaw) + v.z * Math.cos(yaw) }
  /** A part of its model by name. */
  part(name: string): Object3D { let p = this.parts.get(name); if (!p) this.parts.set(name, p = this.copy.root.getObjectByName(name) ?? fail(`This ghost has no part called "${name}".`, 'Its parts are those of the model it copies.')); return p }
  get visible() { return this.object.visible }
  /** Takes it away. */
  remove() { if (this.gone) return; this.gone = true; this.object.removeFromParent() }

  /** Where in the recording it is by now. */
  private clock(dt: number): number {
    const { o, run, g } = this; if (o.time) return o.time(); if (o.late === undefined) { const t = g.time - this.born + (g.alpha - 1) / 60, l = run.seconds - run.start; return run.start + (o.loop && l > 0 ? Math.max(0, t) % l : t) }
    // Behind the newest entry by so much. It hurries or dawdles a little to stay there, and only jumps when it has lost touch.
    const want = run.seconds - o.late, off = want - this.time; return this.fresh || Math.abs(off) > 1.5 ? want : this.time + dt * clamp(1 + off * 2, 0.6, 1.6)
  }
  /** @internal once a picture. Gives false when it is over. */
  frame(dt: number): boolean {
    if (this.gone) return false; const { run, now, object: ob, o, g } = this, t = this.time = this.clock(dt), end = run.seconds, over = o.late === undefined && t > end + 0.6; run.at(t, now)
    // News is late: it goes straight on for a moment, as it went.
    if (o.late !== undefined && t > end) now.pos.addScaledVector(now.vel, Math.min(0.35, t - end))
    // It comes and goes softly, by the time that has passed: whoever takes a single picture sees it as well.
    const shown = run.count > 0 && now.visible && t >= run.start - 0.05 && !over, went = Math.max(dt, g.time - this.seen); this.seen = g.time; if (this.tint) { let far = 9; for (const p of g.players) if (p.local && !p.bot && p.entity) far = Math.min(far, p.entity.drawnAt.distanceTo(now.pos)); this.tint.w += ((shown && t <= end + 0.05 ? clamp((far - 0.4) / 1.6, 0.15, 1) : 0) - this.tint.w) * (1 - Math.exp(-7 * went)); ob.visible = this.tint.w > 0.01 } else ob.visible = shown
    if (!ob.visible) return true; ob.position.copy(now.pos); ob.quaternion.copy(now.quat); if (this.copy.show) guard('a ghost', () => this.copy.show!(dt, now, this)); this.fresh = false; return true
  }
}
