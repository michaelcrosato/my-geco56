// Endless runners and all their kin: somebody runs by himself along a way that builds itself ahead, and steps aside, jumps and ducks.
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import { Board } from './runner/board'
import { Eye, type RunnerView, type Seen } from './runner/eye'
import { boxes } from './runner/fit'
import { RunnerGame } from './runner/run'
import { setup, type RunnerOptions } from './runner/setup'
import { SHAPES } from './runner/models'
import { RunnerPilot } from './runner/pilot'
import { Show } from './runner/show'
import { teach } from '../ai/bots'
import { KINDS } from '../char/creature-kinds'
import { SPECIES } from '../world/species'
import type { CameraRig } from '../render/camera'

export type * from './runner/setup'
export type { RunnerBeside, RunnerPaletteOptions, RunnerRoad, RunnerStyleName, RunnerStyleOptions, RunnerThingsOptions } from './runner/styles'
export type { RunnerBesideOptions, RunnerCoinsOptions, RunnerDeckOptions, RunnerLane, RunnerLanes, RunnerModel, RunnerMoverOptions, RunnerPutOptions, RunnerRampOptions, RunnerTargetOptions, RunnerThingOptions } from './runner/stretch'
export { RunnerPiece, RunnerThing } from './runner/stretch'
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
      runs.get(g)?.run.stop() // another way takes the place of the one before
      const seen = o.camera, view = seen === false ? null : typeof seen === 'string' ? seen : seen?.mode ?? 'behind', seed = o.seed ?? g.rng.int(0, 1e6)
      const run = new RunnerGame(g, all, { ...setup(o, seed, view, { knows: (m, where) => { if (typeof m === 'string' && !(m in SHAPES) && !(m in SPECIES) && !(m in KINDS)) g.assets.need('model', m, where) }, box: boxes(g) }), together: all.length > 1 && !o.split, ends: (_r, last, since) => board.ends(last, since), stops: () => stops(g, run) }), board: Board = new Board(g, run), show = run.show = new Show(g, run); runs.set(g, { run, board }); strokes(g, run); if (board.marks) show.mark('best', board.marks)
      if (view) watch(g, run, view); if (g.demo) for (const w of run.all) w.drive(1)
      return run
    }
  },
  tick(g, dt) { const r = runs.get(g); if (!r) return; strokes(g, r.run); r.run.tick(dt); r.run.show!.tick(); r.board.tick(dt) },
  frame(g, dt) { const r = runs.get(g); if (!r) return; r.run.show!.frame(dt); r.board.frame() },
  sceneStart(g) { g.on('view', (rig: CameraRig) => runs.get(g)?.run.show!.seen(rig)) },
  sceneEnd(g) { for (const p of g.players) if (p.local) g.inputs.devices.seat(p).strokes = undefined; runs.get(g)?.run.show!.dispose(); runs.delete(g) },
}
/** Fingers of whoever runs stroke over the picture: there is no stick. */
const strokes = (g: Game, run: RunnerGame) => { for (const w of run.all) { const p = w.player; if (p?.local) g.inputs.devices.seat(p).strokes = run.o.tap ? 'tap' : run.ground.free ? 'free' : 'lanes' } }
/** Takes away what is seen of a run, and gives everybody their own hands and eyes again. */
function stops(g: Game, run: RunnerGame) {
  if (runs.get(g)?.run !== run) return; runs.delete(g); run.show!.empties(); if (g.ui) g.ui.lane = false; for (const w of run.all) { const p = w.player; delete (w.who as Entity & { _eye?: unknown })._eye; if (p?.local) g.inputs.devices.seat(p).strokes = undefined; for (const id of ['goals', 'hearts', 'coins', 'metres', 'score']) (p?.hud ?? g.hud)?.remove(id) }
}
/** Hangs up the cameras: one for each part of the screen, or one for all who run in the same picture. */
function watch(g: Game, run: RunnerGame, view: RunnerView) {
  const { views } = run, split = views.length > 1; if (!views[0][0].player?.local) return
  if (split || g.render.rigs.length > 1) g.render.split(views.length); views.forEach((all, i) => {
    const w = all[0], p = w.player!, eye = new Eye(run, view, run.o.camera, !g.challenge && !g.attract?.now && run.o.options.opening !== false), seen: Seen = { s: 0, x: 0, y: 0, floor: 0, legs: w.legs, v: 0, share: 0, height: w.height, aloft: 0, since: 0, ended: 0, why: '', trace: w.trace, spread: 0 }; if (split) p.view = i
    // Between two steps, and between those who share the picture: nobody who still runs is left behind.
    const see = () => { const a = g.alpha, live = all.filter((x) => x.alive), on = live.length || w.going.ended < 1.7 ? undefined : run.all.find((x) => x.alive), l = live.length ? live : [on ?? w] /* whoever is out watches the others */; let s = 0, x = 0, y = 0, back = Infinity, lo = Infinity, hi = -Infinity; for (const q of l) { lo = Math.min(lo, q.legs.x); hi = Math.max(hi, q.legs.x); const at = q.was + (q.s - q.was) * a; s += at; back = Math.min(back, at); x += q.wasX + (q.legs.x - q.wasX) * a; y += q.wasY + (q.legs.y - q.wasY) * a } const n = l.length, f = l[0]; seen.s = n > 1 ? s / n * 0.4 + back * 0.6 : s; seen.x = x / n; seen.y = n > 1 ? run.o.wings ? y / n : 0 : y; seen.floor = n > 1 ? Math.min(...l.map((q) => Math.max(0, q.legs.floor))) : f.legs.floor; seen.legs = f.legs; seen.v = f.speed; seen.share = run.share(f.s); seen.aloft = Math.min(1, ...l.map((q) => q.aloft)); seen.since = run.time; seen.ended = live.length || on ? 0 : w.going.ended; seen.why = w.end; seen.trace = f.trace; seen.spread = hi - lo; return seen }
    if (g.demo) { g.frame(() => eye.title(p.camera, see(), run.time)); return } (w.who as Entity & { _eye?: unknown })._eye = (rig: CameraRig, dt: number, cut: boolean) => eye.frame(rig, see(), dt, cut); p.camera.follow(w.who, { mode: 'third', turn: false, fov: run.o.camera.fov ?? 58 }); p.camera.cut() // it looks at another way than a moment ago
  })
}
