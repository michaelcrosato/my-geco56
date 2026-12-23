// The dojo: seven small tasks, one for each move.
import type { Creature, Entity, Game } from 'geco'
import { Brawl } from './brawl'
import { ISLES } from './islands'
import { models } from './models'
import { scenery } from './scenery'

export async function dojo(g: Game) {
  const M = models(g), B = new Brawl(g, M), isle = ISLES[0], p = g.player; g.sky(isle.sky); g.music({ style: 'eastern', seed: 7, tempo: 104, intensity: 0.35 }); scenery(g, M)
  const live = isle.build(g, M, B); B.island = live; B.food = 0; B.next = 1e9
  const me = B.spawn(p, [0, -3], p.data.animal, { hat: p.data.hat, color: p.color }), f = B.of(me)!; me.yaw = 0; g.camera.follow([me], { mode: 'group', pitch: 0.72, zoom: [15, 24] })
  const master = g.creature('owl', { name: 'Master Hoot', pos: [-6.6, 0.02, 3.2], tall: 1.5, physics: 'none', hat: 'top', voice: 'george' }) as Creature; master.yaw = 2.2
  g.update(() => { master.look(me); if (me.pos.y < -4 || !me.alive) { me.pos.set(0, 1.5, 0); me.vel.set(0, 0, 0); g.fx('appear', me); f.flop = false } })
  let dummy: Creature | undefined; const put = (at: [number, number], belly = 0) => { dummy?.remove(); B.list = B.list.filter((x) => x === f); dummy = B.spawn(undefined, at, 'elephant', { color: '#8a8f9c', name: 'Straw Momo' }); dummy.restyle({ color: '#e2bd74', material: 'fuzzy' }); if (belly) B.fatten(B.of(dummy)!, belly, true); g.fx('appear', dummy); return dummy }
  const TOTAL = 7; let n = 0; const good = async () => { g.sfx('checkpoint'); g.fx('confetti', me, { scale: 0.7 }); void master.play('cheer'); await g.wait(1) }
  const task = async (goal: string, say: string, done: () => boolean, hint?: string) => { g.state.step = ++n; g.hud.goal(goal, () => `${n} / ${TOTAL}`); void g.say(master, say, { seconds: 6 }); if (hint) g.hud.hint(hint, { done }); await g.until(done); await good() }
  await g.wait(0.6)
  let laps = 0; const spots: [number, number][] = [[4, 2], [-4, 2], [0, -4]]; let mark: Entity | undefined; const flag = () => { mark?.remove(); mark = laps < 3 ? M.lantern().put({ pos: [spots[laps][0], 0.5, spots[laps][1]], body: 'none' }) as Entity : undefined }; flag()
  g.update(() => { if (laps < 3 && Math.hypot(me.pos.x - spots[laps][0], me.pos.z - spots[laps][1]) < 1.2) { laps++; g.sfx('coin', { pitch: 1 + laps * 0.1 }); g.fx('sparkle', me); flag() } })
  await task('Run to the *lanterns*', 'Welcome to the dojo! First, legs. Run to the lanterns.', () => laps >= 3, '[move] to run')
  let jumps = 0, dashes = 0, flops = 0; me.on('jump', () => { jumps++ }); me.on('dash', () => { dashes++ })
  jumps = 0; await task('*Jump* twice', 'Now hop! Up and up.', () => jumps >= 2, '[jump] to jump')
  dashes = 0; await task('*Dash* twice', 'A dash saves you at the edge, and bumps whoever is in the way.', () => dashes >= 2, '[dash] to dash, on the ground or in the air')
  B.drop('dumpling', [2.5, 0]); B.drop('dumpling', [-2.5, 0]); await task('Eat *two dumplings*', 'Eat! A round belly is hard to push. But it is slower, and the island feels it.', () => f.belly >= 2)
  let quick = 0, full = 0; put([0, 2.5]); g.on('blow', (_who: any, by: any, k: number) => { if (by === me) { if (k > 0.75) full++; else quick++ } })
  await task('Tap to *shove* the straw wrestler', 'Tap to shove. Quick, but gentle.', () => quick + full >= 2, '[bump] for a quick shove')
  put([0, 5.2]); let sent = false; g.update(() => { if (dummy && dummy.alive && dummy.pos.y < -2) { dummy.remove(); dummy = undefined; if (full) sent = true; else if (n === 6) { full = 0; put([0, 5.2]) } } })
  full = 0; await task('*Hold*, then let go: knock him off!', 'Hold it, hold it, and let go! Send him flying off the edge.', () => sent, 'Hold [bump], walk up, let go')
  put([2.5, 1]); flops = 0; g.update(() => { flops = B.score(p).flops }); const was = B.score(p).flops; await task('*Belly flop*: shove in mid-air', 'And last, my favourite. Jump, then shove in the air. Splat!', () => flops > was, '[jump], then [bump] in the air')
  g.save.trained = true; void g.say(master, 'You are ready. Go and make somebody fly!', { seconds: 4 }); g.fx('fireworks', [0, 2, 3]); await g.wait(1.2)
  g.win({ title: 'Ready to rumble!', text: 'Eat, grow, and mind the edge.', stars: 3 })
}
