import type { Game, Place } from 'geco'
import type { Models } from './models'
/** What both courses are built from. */
export function kit(g: Game, m: Models) {
  const s = g.state; s.letters = 0; s.all = 0
  return {
    rock(x0: number, x1: number, top: number, h: number, z = 0, d = 3.4) { const w = x1 - x0, round = d > 3.4, e = g.box({ pos: [x0 + w / 2, top - h / 2, z], size: [w, h, d], shadow: false }); e.visible = false; e.data.surface = 'grass'; m.block(w, h, d, round).put({ pos: [x0 + w / 2, top, z] })
      return e },
    letters(...at: Place[]) { for (const pos of at) { s.all++; g.pickup({ model: m.letter.copy(), pos, r: 0.8, magnet: 1.8, tag: 'letter', sfx: 'pickup', get: () => { s.letters++ } }) } },
    /** An arc of letters that shows how to jump. */
    arc(a: [number, number, number], b: [number, number, number], up: number, n = 3) { this.letters(...Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up * 4 * t * (1 - t) - 0.15, a[2] + (b[2] - a[2]) * t] as Place })) },
    /** A postbox that remembers how far you came. */
    post(name: string, at: [number, number, number], yaw: number, dz = 0) {
      const box = m.postbox.put({ pos: [at[0], at[1], at[2] + dz], body: 'none', scale: 1.05 }); let up = false
      g.zone({ pos: [at[0], at[1] + 0.6, at[2]], r: 1.7, enter: (who) => { if (up) return; up = true; g.checkpoint(at, yaw); g.tween(box.part('flag').rotation, { x: -Math.PI }, 0.5, { ease: 'back' }); g.sfx('checkpoint', { at: box }); g.fx('sparkle', [at[0], at[1] + 1.4, at[2] + dz]); s.run?.split(name); who.hp = who.maxHp } })
    },
    foe(kind: 'mushroom' | 'hedgehog', at: [number, number, number], along: [number, number]) {
      const e = g.creature(kind, { pos: at, tall: kind === 'mushroom' ? 1 : 0.8, hp: 10, tag: ['enemy', ...kind === 'hedgehog' ? ['spiky'] : []], team: 'wild', speed: 1.5, jump: 0, seed: at[0]}); let to = 1; if (kind === 'hedgehog') e.expression('angry')
      e.update = () => { const dx = at[0] + along[0] * to - e.pos.x, dz = at[2] + along[1] * to - e.pos.z; if (Math.hypot(dx, dz) < 0.3) to = -to; e.move({ x: dx, z: dz }); for (const p of g.near(e, 0.95, 'player')) if (p.safe <= 0 && Math.abs(p.pos.y - e.pos.y) < 0.55) { p.hurt(1, { from: e, push: 7, lift: 6 }); p.safe = 1.2 } }
      return e
    },
  }
}
