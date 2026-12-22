import type { Game, Hero } from 'geco'
/** One stretch of the way: what to press until something is true. Reaching `save` makes it the place to go on from after a fall. */
export interface Leg { until: (h: Hero) => boolean; move?: [number, number]; to?: [number, number]; hold?: string[]; press?: string[]; save?: boolean; most?: number }
/** Plays the course: behind the title, and in the test that proves that it can be won. */
export function bot(g: Game, hero: Hero, legs: Leg[]) {
  let i = 0, from = 0, t = 0, fresh = 0; const I = hero.player!.input
  let rest = 0; g.on('respawned', () => { g.emit('fell', i, hero.data.last); i = from; t = 0; fresh = 0; rest = 3.4 }) // boards that broke need time to come back
  g.update((dt) => {
    const l = legs[i]; if ((rest -= dt) > 0 || !l || !hero.alive) return I.set({ move: [0, 0], hold: [] }); t += dt
    const lift = l.press && !fresh, set: any = { hold: lift ? [] : l.hold ?? [], press: fresh === 1 ? l.press ?? [] : [] }; // a finger has to come up before it can press again
    if (l.to) { const x = l.to[0] - hero.pos.x, z = l.to[1] - hero.pos.z, d = Math.max(0.6, Math.hypot(x, z)); set.dir = { x: x / d, z: z / d } } else set.move = l.move ?? [0, 0]
    I.set(set); fresh++; if (lift) return
    if (l.until(hero)) { if (l.save) from = i + 1; i++; t = 0; fresh = 0 } else if (t > (l.most ?? 7)) { g.emit('stuck', i); t = 0; i = from; hero.pos.y = -50; fresh = 0 }
  })
}
