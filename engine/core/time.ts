import { Color, Vector3 } from 'three'
import { EASES, type Ease, clamp } from './math'
import { fail, guard, pickNamed } from './errors'

/** Simulation steps per second. Game rules always run at this fixed rate; drawing runs as fast as the screen. */
export const HZ = 60
export const STEP = 1 / HZ

/** Something scheduled. Call cancel() to stop it. */
export interface Handle { cancel(): void; readonly done: boolean }

export interface TweenOptions {
  /** How it eases. Default 'inOut'. */
  ease?: Ease
  /** Seconds to wait before it starts. */
  delay?: number
  /** Run again and again. */
  loop?: boolean
  /** With loop: go back and forth instead of jumping to the start. */
  yoyo?: boolean
  /** Called on each step with progress 0..1. */
  step?: (t: number) => void
  /** The same as step. */
  update?: (t: number) => void
  /** The same as step. */
  onUpdate?: (t: number) => void
  /** Called once at the end. */
  done?: () => void
}

type Job = { at: number; every: number; fn: () => void; dead: boolean; seq: number; /** Made by the game itself, with g.after or g.every. */ open?: boolean }
type Track = { obj: any; key: string; from: any; to: any; kind: 'number' | 'vector' | 'color' }
type Tween = { t: number; dur: number; ease: (t: number) => number; tracks: Track[]; o: TweenOptions; dead: boolean; resolve?: () => void; dir: 1 | -1 }
type Until = { test: () => any; resolve: (v: any) => void; dead: boolean }

/** Timers, tweens and waits, all in game time: they pause with the game and vanish with the scene. */
export class Clock {
  /** Seconds of game time since the scene started. */
  time = 0
  tick = 0
  private jobs: Job[] = []; private tweens: Tween[] = []; private untils: Until[] = []; private seq = 0
  /** Set when a wait finished on this step, so the loop lets async code run before the next one. */
  woke = false

  private sleeping = 0
  /** @internal Some code waits for game time to pass. */
  get waiting() { return this.sleeping > 0 || this.untils.length > 0 || this.tweens.some((t) => t.resolve) }

  /** @internal The timers of g.after and g.every, each with what ends it. Those by which the engine ends what it has begun are not among them. */
  *going(): Generator<[object, () => void]> { for (const x of this.jobs) if (x.open && !x.dead) yield [x, () => { x.dead = true }] }
  /** @internal Gives back what forgets every timer and tween made from now on. */
  mark() { const n = this.seq, old = new Set(this.tweens); return () => { for (const j of this.jobs) if (j.seq >= n) j.dead = true; for (const t of this.tweens) if (!old.has(t)) t.dead = true } }

  private ours = false
  /** @internal Timers that fn begins are the engine's own, whichever way it does so: how a body goes away is no part of a mission that ends meanwhile. ours: false for what somebody does in the middle of that because they hear of it: that is theirs. */
  own(fn: () => void, ours = true) { const was = this.ours; this.ours = ours; try { fn() } finally { this.ours = was } }

  /** Calls fn once after some seconds. */
  after(seconds: number, fn: () => void, open = false): Handle { return this.add(seconds, 0, fn, open) }
  /** Calls fn again and again, first after one interval. */
  every(seconds: number, fn: () => void, open = false): Handle {
    if (!(seconds > 0)) fail(`g.every(${seconds}) needs an interval above 0.`, 'Use g.update(fn) for something that runs on every step.')
    return this.add(seconds, seconds, fn, open)
  }
  private add(delay: number, every: number, fn: () => void, open: boolean): Handle {
    if (typeof delay !== 'number' || Number.isNaN(delay)) fail(`A timer was given ${delay} as its time.`, 'Pass seconds first, then the function: g.after(1.5, () => …).')
    if (typeof fn !== 'function') fail('A timer was given no function.', 'Pass seconds first, then the function: g.after(1.5, () => …).')
    const job: Job = { at: this.time + Math.max(0, delay), every, fn, dead: false, seq: this.seq++, open: open && !this.ours }
    this.jobs.push(job)
    return { cancel() { job.dead = true }, get done() { return job.dead } }
  }
  /** For async code: await g.wait(1). Never finishes if the scene ends first. */
  wait(seconds: number): Promise<void> { this.sleeping++; return new Promise((r) => { this.after(seconds, () => { this.sleeping--; this.woke = true; r() }) }) }
  /** For async code: waits until test() is true, and gives back its value. */
  until<T>(test: () => T): Promise<T> { return new Promise((r) => { this.untils.push({ test, resolve: r, dead: false }) }) }

  /**
   * Changes numbers, vectors and colours smoothly: tween(entity.pos, { y: 3 }, 0.5).
   * Await it, or keep the handle to cancel it.
   */
  tween(obj: any, to: Record<string, any>, seconds: number, o: TweenOptions = {}): Handle & PromiseLike<void> {
    if (!obj || typeof obj !== 'object') fail(`g.tween() needs an object to change, but got ${obj}.`, 'Example: g.tween(door.pos, { y: 3 }, 0.6).')
    const tracks: Track[] = []
    for (const [key, target] of Object.entries(to)) {
      const cur = obj[key]
      if (typeof cur === 'number') { if (typeof target !== 'number' || Number.isNaN(target)) fail(`g.tween(): ${key} must be a number, got ${target}.`, `Example: { ${key}: 1 }.`); tracks.push({ obj, key, from: cur, to: target, kind: 'number' }) }
      else if (cur?.isVector3) { const a = cur.clone(), b = Array.isArray(target) ? new Vector3().fromArray(target) : typeof target === 'number' ? new Vector3(target, target, target) : a.clone().copy({ ...a, ...target } as any); tracks.push({ obj, key, from: a, to: b, kind: 'vector' }) }
      else if (cur?.isColor) tracks.push({ obj, key, from: cur.clone(), to: new Color(target), kind: 'color' })
      else fail(`g.tween(): the object has no number, vector or colour called "${key}".`, `It has: ${Object.keys(obj).slice(0, 12).join(', ')}.`)
    }
    const tw: Tween = { t: -(o.delay ?? 0), dur: Math.max(1e-6, seconds), ease: pickNamed(EASES, o.ease ?? 'inOut', 'ease', 'g.tween()'), tracks, o, dead: false, dir: 1 }
    o.step ??= o.update ?? o.onUpdate; this.tweens.push(tw)
    const self = this, promise = () => new Promise<void>((r) => { if (tw.dead) r(); else tw.resolve = () => { self.woke = true; r() } })
    return { cancel() { tw.dead = true }, get done() { return tw.dead }, then: (a: any, b: any) => promise().then(a, b) }
  }

  /** Advances one step. */
  advance(dt: number) {
    this.time += dt; this.tick++
    const now = this.time + 1e-9
    if (this.jobs.length) {
      const due = this.jobs.filter((j) => !j.dead && j.at <= now).sort((a, b) => a.at - b.at || a.seq - b.seq)
      for (const j of due) {
        if (j.dead) continue
        if (j.every) j.at += j.every; else j.dead = true
        guard('timer', j.fn)
      }
      this.jobs = this.jobs.filter((j) => !j.dead)
    }
    for (const tw of this.tweens) {
      if (tw.dead) continue
      tw.t += dt
      if (tw.t < 0) continue
      const raw = clamp(tw.t / tw.dur), k = tw.ease(tw.dir > 0 ? raw : 1 - raw)
      for (const r of tw.tracks) {
        if (r.kind === 'number') r.obj[r.key] = r.from + (r.to - r.from) * k
        else if (r.kind === 'vector') r.obj[r.key].lerpVectors(r.from, r.to, k)
        else r.obj[r.key].lerpColors(r.from, r.to, k)
      }
      if (tw.o.step) guard('tween step', () => tw.o.step!(k))
      if (raw >= 1) {
        if (tw.o.loop) { tw.t -= tw.dur; if (tw.o.yoyo) tw.dir = -tw.dir as 1 | -1 }
        else { tw.dead = true; if (tw.o.done) guard('tween done', tw.o.done); tw.resolve?.() }
      }
    }
    this.tweens = this.tweens.filter((t) => !t.dead)
    for (const u of this.untils) {
      if (u.dead) continue
      const v = guard('g.until()', u.test)
      if (v) { u.dead = true; this.woke = true; u.resolve(v) }
    }
    this.untils = this.untils.filter((u) => !u.dead)
  }
  /** Forgets everything scheduled. The scene calls this when it ends. */
  clear() { for (const j of this.jobs) j.dead = true; for (const t of this.tweens) t.dead = true; this.jobs = []; this.tweens = []; this.untils = []; this.sleeping = 0; this.time = 0; this.tick = 0 }
}
