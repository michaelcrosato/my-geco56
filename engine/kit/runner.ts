// Endless runners and all their kin: somebody runs by himself along a way that builds itself ahead, and steps aside, jumps and ducks.
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { Board } from './runner/board'
import { Eye } from './runner/eye'
import { RunnerGame, type RunnerState } from './runner/run'
import { setup, type RunnerOptions } from './runner/setup'
import { RunnerPilot } from './runner/pilot'
import { Show } from './runner/show'
import { teach } from '../ai/bots'
import type { CameraRig } from '../render/camera'

export type * from './runner/setup'
export { RunnerGame, RunnerState } from './runner/run'

declare module '../game' {
  interface Game {
    /** An endless runner: hero runs by himself along a way that builds itself ahead, always fair, and steps aside, jumps and ducks by swipes, keys or stick: g.runner(hero, { style: 'forest' }). */
    runner(who: Entity | Entity[], o?: RunnerOptions): RunnerGame
  }
}
/** The computer player that runs ahead where there is no such way. */ let plain: ReturnType<typeof teach>
const runs = new WeakMap<Game, { run: RunnerGame; board: Board }>()
export const runnerPlugin: Plugin = {
  name: 'runner', order: 7,
  install(g) {
    if (!plain) plain = teach('runner', (a, o, dt, mem) => { const r = runs.get(a.g)?.run, w = r?.all.find((x) => x.player === a.player); if (w) (mem.pilot ??= new RunnerPilot(r!, w, o.skill ?? a.skill)).tick(a.player.input); else plain!(a, o, dt, mem) })
    g.runner = (who, o = {}) => {
      check(o, 'RunnerOptions', 'g.runner'); const all = [who].flat(); if (!all.length || !all.every((e) => e instanceof Entity)) fail('g.runner() needs somebody who runs.', "Example: g.runner(g.character('runner_f', { control: true }), { style: 'forest' }).")
      // On a title somebody runs along an empty way, and picks up coins.
      if (g.demo) o = { ...o, pieces: { calm: { long: 46, build(p) { const l = p.lane(); p.coins(4, l, { over: 14 }); p.coins(26, p.lane(l), { over: 14 }) } } }, patterns: 0, corners: undefined, gifts: false, goals: false, hud: false, long: undefined }
      const cam = o.camera, view = cam === false ? null : typeof cam === 'string' ? cam : cam?.mode ?? 'behind', seed = o.seed ?? g.rng.int(0, 1e6)
      const run = new RunnerGame(g, all, { ...setup(o, 1.78, all.length, seed, view), together: false, ends: (_r, last, since) => board.ends(last, since) }), board: Board = new Board(g, run); runs.set(g, { run, board }); run.show = new Show(g, run)
      if (view) for (const w of run.all) watch(g, run, w, view); if (g.demo) for (const w of run.all) w.drive(1)
      return run
    }
  },
  tick(g, dt) { const r = runs.get(g); if (!r) return; for (const w of r.run.all) { const p = w.player; if (p?.local) g.inputs.devices.seat(p).strokes = r.run.o.tap ? 'tap' : r.run.ground.free ? 'free' : 'lanes' } r.run.tick(dt); r.run.show!.tick(); r.board.tick(dt) },
  frame(g, dt) { const r = runs.get(g); if (!r) return; r.run.show!.frame(dt); r.board.frame() },
  sceneEnd(g) { for (const p of g.players) if (p.local) g.inputs.devices.seat(p).strokes = undefined; runs.get(g)?.run.show!.dispose(); runs.delete(g) },
}
function watch(g: Game, run: RunnerGame, w: RunnerState, view: 'behind' | 'side' | 'top') {
  const p = w.player; if (!p?.local) return; const eye = new Eye(run.way, view, run.o.camera, true), seen = { s: 0, x: 0, y: 0, floor: 0, legs: w.legs, v: 0, share: 0, height: w.height, aloft: 0, since: 0, ended: 0, why: '' }; let x = 0, y = 0, tick = -1, lx = 0, ly = 0
  const see = () => { const a = g.alpha; if (g.clock.tick !== tick) { if (tick < 0) { lx = w.legs.x; ly = w.legs.y } else { lx = x; ly = y } x = w.legs.x; y = w.legs.y; tick = g.clock.tick }
    seen.s = w.was + (w.s - w.was) * a; seen.x = lx + (x - lx) * a; seen.y = ly + (y - ly) * a; seen.floor = w.legs.floor; seen.v = w.speed; seen.share = run.share(w.s); seen.aloft = Math.min(1, w.aloft); seen.since = run.time; seen.ended = w.going.ended; seen.why = w.end; return seen }
  if (g.demo) { g.frame(() => eye.title(p.camera, see(), run.time)); return }
  ;(w.who as Entity & { _eye?: unknown })._eye = (rig: CameraRig, dt: number, cut: boolean) => eye.frame(rig, see(), dt, cut)
  p.camera.follow(w.who, { mode: 'third', turn: false, fov: run.o.camera.fov ?? 58 })
}
