// Heroes and foes stay in sight. Smoke, fire and flashes are laid over a picture one by one, and a few thin clouds together hide a fighter as surely as a wall. So once they are drawn the pipeline looks at
// what they cover (render/passes.ts: clear) and gives back a share of whoever counts, post.clear of them. This says who that is: everybody who plays, and whoever has health and moves near them;
// and only while something large really lies between them and an eye, for the pass costs a little.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { clamp } from '../core/math'
import type { Effects } from './effects'
import { F, P } from './particles'

/** So many at once, whoever is nearest to the players first; and within so many metres of them. */
const MOST = 8, NEAR = 30
/** What reaches no farther than this hides nobody. */
const THIN = 0.12
/** So much of somebody has to be covered, by what is that thick and that near to their middle: the dust that whoever runs throws up behind them is much less, and the pass for that would never end. */
const ENOUGH = 0.15
interface Kept { e: Entity; /** How much of them counts now, 0 to 1. */ k: number; far: number; wanted: boolean; covered: boolean; mid: Vector3; tall: number; wide: number }
/** A line of sight: from an eye to somebody. */
interface Line { x: Kept; ex: number; ey: number; ez: number; dx: number; dy: number; dz: number; long: number; /** How much of them is covered so far. */ cover: number }
/** Who sits in a car is hidden when the car is. */
const whole = (e: Entity) => { while (e.parent) e = e.parent; return e }

export class Clear {
  private list: Kept[] = []; private turn = 0; private readonly lines: Line[] = []
  constructor(readonly g: Game, private readonly fx: Effects) {}
  /** Whom one should see, asked anew a few times a second. */
  private choose() {
    const { g, list } = this, heroes: Entity[] = [], round: Vector3[] = []; for (const p of g.players) if (p.entity?.alive) { const e = whole(p.entity); heroes.push(e); round.push(e.drawnAt) }
    if (!heroes.length) for (const { three, at, rig } of g.render.eyes.own) round.push(three.getWorldDirection(new Vector3()).multiplyScalar(rig!.focus).add(at)) // nobody in particular: what is looked at
    const want = (e: Entity, far: number) => { const x = list.find((q) => q.e === e); if (x) { x.wanted = true; x.far = far } else list.push({ e, k: 0, far, wanted: true, covered: false, mid: new Vector3(), tall: 0, wide: 0 }) }
    for (const x of list) x.wanted = false; for (const e of heroes) want(e, 0)
    for (const e of g.entities) {
      if (!e.alive || e.maxHp <= 0 || e.parent || e.age < 0.3 /* a puff in which somebody appears has to hide that */ || !(e.actor || e.body && e.body.kind !== 'static') || heroes.includes(e)) continue
      let far = NEAR; for (const p of round) far = Math.min(far, p.distanceTo(e.pos)); if (far < NEAR) want(e, far)
    }
    list.sort((a, b) => +b.wanted - +a.wanted || a.far - b.far)
  }
  /** Finds out who has something large before them, for any eye. */
  private look() {
    const { g, list, lines, fx } = this, { d, n } = fx.particles; lines.length = 0
    for (let i = 0; i < list.length; i++) {
      const x = list[i]; x.covered = false; if (i >= MOST || !x.wanted || !this.place(x)) continue; if (fx.ribbons.busy) { x.covered = true; continue }
      for (const { three: c } of g.render.eyes.own /* only their pictures do without the glare */) { const e = c.matrixWorld.elements, dx = x.mid.x - e[12], dy = x.mid.y - e[13], dz = x.mid.z - e[14]; lines.push({ x, ex: e[12], ey: e[13], ez: e[14], dx, dy, dz, long: dx * dx + dy * dy + dz * dz, cover: 0 }) }
    }
    if (lines.length) for (let i = 0, k = 0; i < n; i++, k += P) {
      if (d[k + F.r] / 0.6 < THIN || d[k + F.age] < 0) continue; const { half, thick } = fx.particles.looks(k)
      for (const l of lines) {
        if (l.x.covered) continue; const x = d[k] - l.ex, y = d[k + 1] - l.ey, z = d[k + 2] - l.ez, t = (x * l.dx + y * l.dy + z * l.dz) / l.long, far = half + Math.max(l.x.tall, l.x.wide), off = x * x + y * y + z * z - t * t * l.long; if (t < 0 || t > 1.15 || off > far * far) continue
        l.cover += Math.min(1, half * half / (l.x.tall * l.x.wide)) * thick * (1 - Math.sqrt(Math.max(0, off)) / far); if (l.cover > ENOUGH) l.x.covered = true
      }
    }
  }
  /** Where somebody is drawn, and how large. False if they are not to be seen. */
  private place(x: Kept): boolean {
    const e = x.e as Entity & { rig?: unknown; radius?: number }; if (!e.alive || !e._ob.visible) return false; const { min, max } = this.fx.shapeOf(e).box, p = e.drawnAt
    x.tall = (max.y - min.y) / 2; x.wide = e.rig ? Math.max((e.radius ?? 0) * 1.5, x.tall * 0.72) /* arms reach farther than bodies */ : Math.max(max.x - min.x, max.z - min.z) * 0.55; x.mid.set(p.x, p.y + (min.y + max.y) / 2, p.z); return x.tall > 0
  }
  frame(dt: number) {
    const { list, fx } = this, { pipeline: L } = this.g.render, { who, how } = L.clear; if (!(L.post.clear > 0) || !fx.particles.n && !fx.ribbons.busy) { who[0].w = 0; for (const x of list) x.k = 0; return }
    if (this.turn % 6 === 0) this.choose(); if (this.turn++ % 3 === 0) this.look()
    for (let i = list.length - 1; i >= 0; i--) { const x = list[i]; x.k = clamp(x.k + (x.covered && x.wanted ? 8 : -4) * dt); if (!x.wanted && !x.k || !this.place(x)) list.splice(i, 1) }
    let n = 0; for (const x of list) if (x.k > 0 && n < MOST) { who[n].set(x.mid.x, x.mid.y, x.mid.z, x.tall * 1.08 + 0.05); how[n++].set(x.wide, x.k, x.tall, 0) } if (n < MOST) who[n].w = 0
  }
  clear() { this.list.length = 0; this.turn = 0; this.g.render.pipeline.clear.who[0].w = 0 }
}
