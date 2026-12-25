// The clock of a run, its split times, and the ghost of the best one: for time trials of any game. Kept in the save of this machine
// and only for looks, so it is safe while playing online.
import { Color, Mesh, NormalBlending, Object3D, ShaderMaterial, SkinnedMesh, Vector3 } from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import { angleTo, clamp, toColor, type Tint } from '../core/math'
import { Animator } from './anim'
import { Character, POSES } from './character'
import { Creature } from './creature'
import { Hero } from './hero'
import { Lively } from './lively'

export interface RunOptions {
  /** Under which name the best run is kept: one for each level. Default the scene and its level. */
  name?: string
  /** Shows the best run as a see-through runner. Default true; a colour tints it. */
  ghost?: boolean | Tint
  /** Shows the clock at the top. Default true. */
  clock?: boolean
  /** Starts the clock with the first step ('move', the default) or at once ('now'). */
  start?: 'move' | 'now'
}
export interface RunResult { /** Seconds it took. */ time: number; /** The best before this one, if there was one. */ before?: number; /** Is it the best now? */ record: boolean; /** Seconds slower (+) or faster (-) than the best before. */ gap: number }
interface Kept { time: number; splits: Record<string, number>; path: number[] }
const EVERY = 6, DOING = ['stand', 'walk', 'run', 'crouch', 'jump', 'fall', 'swim', 'dash', 'wall', 'hang', 'pull', 'climb', 'rope', 'rail', 'zip', 'glide', 'pound', 'slide', 'dead'], FIELDS = 5
/** 83.4 → 1:23.40 */
export const clockText = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const gapText = (s: number) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)}`

/** A run against the clock and against its own ghost. */
export class Run {
  /** Seconds since it began. Stands still before the first step and after finish(). */ time = 0
  /** The best time so far, or nothing. */ best?: number
  /** Split times of this run by name. */ readonly splits: Record<string, number> = {}
  running = false; over = false
  readonly key: string; private kept?: Kept; private path: number[] = []; private n = 0; private from = new Vector3(); private clock?: HTMLElement; private gap?: HTMLElement; private gapAt = -9; private shade?: Shade; private began = 0
  constructor(readonly g: Game, readonly who: Entity, readonly o: RunOptions) {
    this.key = `run:${o.name ?? g.sceneName + (g.sceneParams?.level !== undefined ? ':' + g.sceneParams.level : '')}`; const k = g.save[this.key]; if (k?.time > 0) { this.kept = { time: k.time, splits: { ...k.splits }, path: [...k.path ?? []] }; this.best = k.time } this.from.copy(who.pos); if (o.start === 'now') this.go()
    if (o.clock !== false) { const el = (g as any).hud?.html?.('run', '<div style="display:grid;justify-items:center;gap:calc(4*var(--g-u,1px));font-variant-numeric:tabular-nums"><div class="ui-it ui-timer"><span class="ui-run-t">0:00.00</span></div><div class="ui-run-gap" style="font-weight:800;padding:.1em .7em;border-radius:99px;background:#0d1420b0;opacity:0;transition:opacity .25s;font-size:calc(17*var(--g-u,1px))"></div></div>', { at: 'top' }) as HTMLElement | undefined; this.clock = el?.querySelector('.ui-run-t') as HTMLElement ?? undefined; this.gap = el?.querySelector('.ui-run-gap') as HTMLElement ?? undefined }
  }
  /** Starts the clock. By itself it starts with the first step. */
  go() { if (!this.running && !this.over) { this.running = true; this.began = this.g.time } return this }
  /** Notes the time at a place, such as a checkpoint, and shows how far ahead or behind the best run it is. Each name counts once. */
  split(name: string): number | undefined {
    if (!this.running || name in this.splits) return; this.splits[name] = this.time; const was = this.kept?.splits[name], d = was === undefined ? undefined : this.time - was; this.say(d === undefined ? `${name} ${clockText(this.time)}` : `${name} ${gapText(d)}`, d); return d
  }
  /** Stops the clock and keeps the run if it is the best. */
  finish(): RunResult {
    const g = this.g, before = this.kept?.time, record = this.running && (before === undefined || this.time < before - 1e-6), gap = before === undefined ? 0 : this.time - before; if (this.running) { this.note(); this.running = false; this.over = true; if (record) { this.best = this.time; g.save[this.key] = { time: +this.time.toFixed(4), splits: Object.fromEntries(Object.entries(this.splits).map(([k, v]) => [k, +v.toFixed(3)])), path: this.path.length < 24000 ? this.path : [] } } this.say(before === undefined ? '' : gapText(gap), gap) } return { time: this.time, before, record, gap }
  }
  /** Begins again from the start, against the best run so far. */
  restart() { const k = this.g.save[this.key]; if (k?.time > 0) this.kept = { time: k.time, splits: { ...k.splits }, path: [...k.path ?? []] }; this.running = this.over = false; this.time = 0; this.path = []; this.n = 0; for (const s of Object.keys(this.splits)) delete this.splits[s]; this.from.copy(this.who.pos); this.shade?.remove(); this.shade = undefined; return this }
  /** Forgets the best run. */
  forget() { delete this.g.save[this.key]; this.kept = undefined; this.best = undefined; this.shade?.remove(); this.shade = undefined }
  private say(text: string, d?: number) { if (!this.gap) return; this.gap.textContent = text; this.gap.style.color = d === undefined ? 'inherit' : d <= 0 ? 'var(--g-good,#5fe08a)' : 'var(--g-bad,#ff7a6a)'; this.gapAt = this.g.time; this.gap.style.opacity = text ? '1' : '0' }
  private note() { const p = this.who.pos; this.path.push(Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(this.who.yaw * 100), Math.max(0, DOING.indexOf((this.who as any).doing ?? ((this.who as any).pacing > 0.3 ? 'run' : 'stand')))) }
  /** @internal */ tick(dt: number) {
    const w = this.who; if (!this.running && !this.over) { if (this.n < 20) { this.n++; this.from.copy(w.pos); return } if (Math.hypot(w.pos.x - this.from.x, w.pos.z - this.from.z) > 0.15 || w.pos.y - this.from.y > 0.3) this.go(); else return this.n = 20, undefined }
    if (!this.running) return; if (this.g.over) { this.running = false; this.over = true; return } if (this.path.length === 0) this.n = 0; if (this.n++ % EVERY === 0) this.note(); this.time += dt
  }
  /** @internal */ frame(dt: number) {
    if (this.clock) { const s = clockText(this.time); if (this.clock.textContent !== s) this.clock.textContent = s } if (this.gap && this.g.time - this.gapAt > 2.6 && this.gap.style.opacity !== '0' && !this.over) this.gap.style.opacity = '0'
    const k = this.kept; if (!k?.path.length || this.o.ghost === false) return; const s = this.shade ??= new Shade(this.g, this.who, typeof this.o.ghost === 'boolean' || this.o.ghost === undefined ? '#8fdcff' : this.o.ghost), P = k.path, n = P.length / FIELDS, t = this.running ? this.time + (this.g.alpha - 1) / 60 : this.over ? this.time : 0, u = clamp(t * 60 / EVERY, 0, n - 1), i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, i + 1), f = u - i, a = i * FIELDS, b = j * FIELDS, L = (c: number) => (P[a + c] + (P[b + c] - P[a + c]) * f) / 100, far = Math.hypot(P[b] - P[a], P[b + 2] - P[a + 2]) > 400
    s.show(dt, far ? P[a] / 100 : L(0), far ? P[a + 1] / 100 : L(1), far ? P[a + 2] / 100 : L(2), P[a + 3] / 100 + angleTo(P[a + 3] / 100, P[b + 3] / 100) * f, (P[b] - P[a]) / 10, (P[b + 1] - P[a + 1]) / 10, (P[b + 2] - P[a + 2]) / 10, DOING[P[a + 4]] ?? 'run', this.running && t * 60 / EVERY < n + 30)
  }
}

const glass = (color: Tint) => {
  const uniforms = { uColor: { value: toColor(color, new Color()) }, uFade: { value: 0 } }, vertexShader = '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vV; void main() {\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 p = modelViewMatrix * vec4( transformed, 1.0 ); vN = normalMatrix * objectNormal; vV = -p.xyz; gl_Position = projectionMatrix * p; }'
  const solid = new ShaderMaterial({ name: 'ghost-depth', uniforms, vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }', colorWrite: false, depthWrite: true, transparent: true })
  const skin = new ShaderMaterial({ name: 'ghost-run', uniforms, vertexShader, fragmentShader: 'uniform vec3 uColor; uniform float uFade; varying vec3 vN, vV; void main() { float n = abs( dot( normalize( vN ), normalize( vV ) ) ), rim = pow( 1.0 - n, 1.6 ), near = smoothstep( 0.8, 2.6, length( vV ) ); gl_FragColor = vec4( mix( uColor, vec3( 1.0 ), rim * 0.45 ), ( 0.24 + rim * 0.62 ) * uFade * near ); }', transparent: true, depthWrite: false, blending: NormalBlending }); return { solid, skin, uniforms }
}
/** The see-through runner. It is a picture only: no entity, no body. */
class Shade {
  private root = new Object3D(); private mats: ReturnType<typeof glass>; private anim?: Animator; private lively?: Lively; private pivot = new Object3D(); private mix = new Map<string, number>(); private yaw = 0; private top: number
  constructor(readonly g: Game, readonly who: Entity, color: Tint) {
    this.mats = glass(color); let model: Object3D; const w = who as any; this.top = w.speed ?? 6
    if (who instanceof Character) { model = cloneSkinned(who.model); const drop: Object3D[] = []; model.traverse((x) => { if (x.name === 'shade' || x.name === 'hidden' || /^level[1-9]/.test(x.name)) drop.push(x) }); for (const x of drop) x.removeFromParent(); model.position.y = 0; this.anim = new Animator(who.rig, model) }
    else if (who instanceof Creature) { const still = who.still(this.mats.skin); still.position.set(0, 0, 0); still.quaternion.identity(); model = new Object3D(); model.add(still); this.lively = new Lively(this.pivot, model, who.height) }
    else if (who instanceof Hero) { model = who.model.clone(true); const drop: Object3D[] = []; model.traverse((x) => { if (x.name === 'hidden') drop.push(x) }); for (const x of drop) x.removeFromParent(); this.pivot.scale.copy(who.scale); this.lively = new Lively(this.pivot, model, who.height / who.scale.y) }
    else { model = who.object.clone(true); model.position.set(0, 0, 0); model.quaternion.identity() }
    const all: Mesh[] = []; model.traverse((x) => { x.visible = true; if ((x as Mesh).isMesh) all.push(x as Mesh) })
    for (const m of all) { m.material = this.mats.skin; m.renderOrder = 41; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.layers.set(0); const s = (m as any).isSkinnedMesh ? new SkinnedMesh(m.geometry, this.mats.solid) : new Mesh(m.geometry, this.mats.solid); if ((m as any).isSkinnedMesh) { (s as unknown as SkinnedMesh).bind((m as SkinnedMesh).skeleton, (m as SkinnedMesh).bindMatrix); m.parent!.add(s); s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale) } else m.add(s); s.renderOrder = 40; s.frustumCulled = false }
    this.pivot.add(model); this.root.add(this.pivot); this.root.name = 'ghost of the best run'; g.scene.add(this.root)
  }
  show(dt: number, x: number, y: number, z: number, yaw: number, vx: number, vy: number, vz: number, doing: string, on: boolean) {
    const u = this.mats.uniforms.uFade, w = this.who.pos, near = clamp((Math.hypot(w.x - x, w.y - y, w.z - z) - 0.4) / 1.4, 0.12, 1); u.value += ((on ? near : 0) - u.value) * (1 - Math.exp(-7 * dt)); this.root.visible = u.value > 0.01; if (!this.root.visible) return
    this.root.position.set(x, y, z); this.root.rotation.y = this.yaw = yaw; const s = Math.hypot(vx, vz)
    if (this.lively) this.lively.update(dt, { vx, vy, vz, yaw, grounded: ['stand', 'walk', 'run', 'crouch', 'slide', 'rail'].includes(doing), doing, top: this.top, tilt: 0, rate: vy, flips: 0 })
    if (this.anim) {
      const c = this.who as Character, name = POSES[doing] ?? ({ stand: 'idle', walk: 'walk', run: 'run', crouch: 'crouch_walk', jump: 'jump', fall: 'fall', swim: 'swim', dash: 'run', dead: 'fall' } as Record<string, string>)[doing] ?? 'run', k = 1 - Math.exp(-14 * dt); if (!this.mix.has(name)) this.mix.set(name, this.mix.size ? 0 : 1); let sum = 0
      for (const [n, v] of this.mix) { const q = v + ((n === name ? 1 : 0) - v) * k; if (q < 0.004 && n !== name) this.mix.delete(n); else { this.mix.set(n, q); sum += q } } const base = this.anim.base; base.length = 0; for (const [n, v] of this.mix) { const clip = c._clip(n); if (clip) base.push({ clip, w: v / sum }) }
      const run = c._clip(name); this.anim.advance(dt, run && run.speed ? clamp(s / run.speed, 0.5, 1.9) / run.dur : 0); this.anim.pose()
    }
  }
  remove() { this.root.removeFromParent(); this.mats.skin.dispose(); this.mats.solid.dispose() }
}
const runs = new WeakMap<Game, Run[]>()
export const runsOf = (g: Game) => { let l = runs.get(g); if (!l) runs.set(g, l = []); return l }
export function makeRun(g: Game, who: Entity, o: RunOptions): Run { if (!(who instanceof Entity)) fail('g.run() needs the one who runs.', "Example: const run = g.run(hero, { name: 'meadow' }), then run.split('Bridge') and run.finish()."); const r = new Run(g, who, o); runsOf(g).push(r); return r }
