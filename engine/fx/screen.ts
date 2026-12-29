// What the whole screen feels: shakes, flashes, slow motion, a frozen instant, speed. And explosions that hurt.
import { Color, SRGBColorSpace, Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { STEP } from '../core/time'
import { check, fail } from '../core/errors'
import { clamp, toColor, toVec, type Place, type Tint } from '../core/math'
import type { FxName } from './fx'

export interface ExplodeOptions {
  /** Radius in metres. Default 4. */
  r?: number
  /** Health taken from things at the middle; about a third of it at the edge. Default 0. */
  damage?: number
  /** Metres per second it throws things from the middle. Default 11. */
  push?: number
  /** Who caused it. It is not hurt by it, nor is anyone on its team. */
  from?: Entity
  /** Only hurts and pushes things with this tag (or one of these). */
  tag?: string | string[]
  /** Walls protect what is behind them. Default false. */
  cover?: boolean
  /** The effect to show. Default 'explosion'. */
  fx?: FxName | (string & {}) | false
  color?: Tint
  /** Another sound, or false for none. */
  sfx?: string | false
  /** Camera shake, 0..1. */
  shake?: number | false
  /** False leaves out its light. */
  light?: boolean
}
const _v = new Vector3(), _c = new Color(), _rgb = { r: 0, g: 0, b: 0 }

export class Screen {
  private game = 1; private wrote = 1; private frozen = 0; private slow: { scale: number; seconds: number; real: number } | null = null; private flashing: { a: number; t: number; life: number; c: [number, number, number] } | null = null; private rush = 0; private rushTo = 0; private rushFor = Infinity; /** What lag() asks for, and how far it has got. */ private want = 1; private late = 1
  constructor(readonly g: Game) {}
  reset() { this.game = this.wrote = this.want = this.late = 1; this.frozen = 0; this.slow = null; this.flashing = null; this.rush = this.rushTo = 0; this.rushFor = Infinity }
  flash(color: Tint = '#ffffff', amount = 0.6, seconds = 0.3) { toColor(color, _c).getRGB(_rgb as any, SRGBColorSpace); this.flashing = { a: clamp(amount), t: 0, life: Math.max(0.02, seconds), c: [_rgb.r, _rgb.g, _rgb.b] } }
  slowmo(scale = 0.3, seconds = 0.8) { if (!(scale > 0 && scale <= 1)) fail(`g.slowmo(${scale}) is not possible.`, 'Give a speed above 0 and up to 1, then seconds: g.slowmo(0.3, 1).'); const s = this.slow; if (s && s.scale < scale && s.seconds - s.real > seconds) return; this.slow = { scale, seconds, real: 0 }; this.pace() }
  /** Everything goes slower for as long as somebody aims, until it is told 1. */
  lag(speed: number) { this.want = clamp(speed, 0.05, 1) }
  hitstop(seconds = 0.07) { if (this.g.net?.status && this.g.net.status !== 'off') return /* one player's blow must not freeze the others */; this.frozen = Math.max(this.frozen, Math.min(0.5, seconds)); this.pace() }
  speed(amount = 0.6, seconds = Infinity) { this.rushTo = clamp(amount, 0, 1.5); this.rushFor = seconds }
  get stopped() { return this.frozen > 0 }
  /** Slow motion changes how often steps run, and its length is counted in steps, so every machine of an online game slows down on the same ones. */
  tick() {
    const s = this.slow, real = STEP / Math.max(0.02, this.factor()), d = this.want - this.late; if (s) { s.real += real; if (s.real >= s.seconds) this.slow = null }
    if (d) this.late = Math.abs(d) < real * 7 ? this.want : this.late + Math.sign(d) * real * 7; this.pace()
  }
  private factor() { return this.late * this.motion() }
  private motion() { const s = this.slow; if (!s) return 1; const t = s.real, into = Math.min(0.05, s.seconds * 0.2), out = Math.min(0.3, s.seconds * 0.35), k = t < into ? t / into : t > s.seconds - out ? (s.seconds - t) / out : 1; return 1 + (s.scale - 1) * clamp(k) }
  private pace() { const g = this.g; if (g.speed !== this.wrote) this.game = g.speed; this.wrote = this.frozen > 0 ? 0 : this.game * this.factor(); g.speed = this.wrote }
  frame(dt: number) {
    const post = this.g.render.pipeline.post; if (this.frozen > 0 && !this.g.paused) { this.frozen -= dt; if (this.frozen <= 0) { this.frozen = 0; this.pace() } }
    const f = this.flashing; if (f) { f.t += dt; const k = 1 - f.t / f.life; if (k <= 0) { this.flashing = null; post.flash = [0, 0, 0, 0] } else post.flash = [...f.c, f.a * k * k] as any }
    if ((this.rushFor -= dt) <= 0) { this.rushTo = 0; this.rushFor = Infinity }
    if (this.rush !== this.rushTo) { const d = this.rushTo - this.rush; this.rush = Math.abs(d) < 0.004 ? this.rushTo : this.rush + d * (1 - Math.exp(-(d > 0 ? 9 : 4) * dt)); post.rush = this.rush }
    return this.rush
  }
}

/** Hurts and throws what is near. Runs in the step, with the same result on every machine. */
export function explode(g: Game, at: Place, o: ExplodeOptions = {}): Entity[] {
  check(o, 'ExplodeOptions', 'g.explode'); const p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'g.explode'), r = o.r ?? 4, tags = o.tag === undefined ? null : Array.isArray(o.tag) ? o.tag : [o.tag], found = new Map<Entity, number>()
  const wanted = (e: Entity) => e.alive && e !== o.from && !(o.from?.team && e.team === o.from.team) && (!tags || tags.some((t) => e.is(t)))
  for (const e of g.physics.overlap(p, r)) if (wanted(e) && e.body && (e.body.kind !== 'static' || e.maxHp > 0)) { let d = r; for (const c of e.body.colliders) { const q = c.projectPoint(p, true); if (q) d = q.isInside ? 0 : Math.min(d, Math.hypot(q.point.x - p.x, q.point.y - p.y, q.point.z - p.z)) } found.set(e, d) }
  for (const e of g.entities) if (!e.body && !e.parent && e.maxHp > 0 && wanted(e) && !found.has(e)) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z, Math.max(0, Math.abs(e.pos.y - p.y) - 1.5)); if (d <= r) found.set(e, d) }
  const list = [...found].sort((a, b) => a[0].id - b[0].id), hit: Entity[] = [], push = o.push ?? 11
  for (const [e, d] of list) {
    if (o.cover && !g.physics.clear(_v.copy(p).setY(p.y + 0.4).clone(), { x: e.pos.x, y: e.pos.y + 0.6, z: e.pos.z }, [e, ...(o.from ? [o.from] : [])])) continue
    const k = 1 - 0.67 * (d / r), dir = new Vector3().subVectors(e.pos, p).setY(0); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize(); hit.push(e)
    if (push && (e.body?.kind === 'dynamic' || typeof (e as any)._move === 'function')) { const heavy = e.body?.kind === 'dynamic' ? Math.min(1, Math.max(0.25, 60 / Math.max(1, e.body.mass))) : 1, v = push * k * heavy; e.push(new Vector3(dir.x * v, v * 0.55, dir.z * v)); if (e.body?.kind === 'dynamic') e.body.twist(dir.z * v * 0.8, 0, -dir.x * v * 0.8) }
    if (o.damage) e.hurt(Math.max(1, Math.round(o.damage * k)), { from: o.from, point: p.clone(), kind: 'explosion' })
  }
  const sea = g.water?.height(p.x, p.z) ?? -Infinity; if (Math.abs(p.y - sea) < r * 0.8) { g.water.press([p.x, p.y, p.z], { r: r * 0.6, depth: Math.min(3, r * 0.65), seconds: 0.26, foam: 0.95 }); if (o.fx !== false) g.fx('plunge', [p.x, sea, p.z], { scale: Math.min(2.6, 0.6 + r * 0.32) }) }
  if (o.fx !== false) g.fx(o.fx ?? 'explosion', [p.x, p.y, p.z], { scale: r / 4, color: o.color, sfx: o.sfx, shake: o.shake, light: o.light }); (g as any).noise?.(p, r * 6)
  return hit
}
