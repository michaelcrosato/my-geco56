// How the people of a city look: who they are, what they wear, and which move goes with what they do (Folk). Drawn by the hundred (char/extras.ts). Nothing here is a rule.
import type { Game } from '../../game'
import { angleTo, clamp, damp, wrapAngle, type Rng, type Tint } from '../../core/math'
import { Extras, type Extra } from '../../char/extras'
import type { Shape } from '../garage/motor'
import type { Shown } from './fleet'
import type { Mood, Person } from './folk'

/** A figure of the library, how many of a hundred look like that, and how it walks. */
export interface Figure { model: string; often: number; walk: string[]; run: string; tops?: Tint[]; legs?: Tint[]; hair?: Tint[] }
const TOPS: Tint[] = ['#8c3b2e', '#2f4f6b', '#d9d2c3', '#3f5a42', '#c78a3a', '#6b4a6e', '#23262b', '#a9b4b8', '#b5533c', '#4d7a86', '#e3c7a8', '#7a2f3d'], LEGS: Tint[] = ['#26303f', '#3b3a38', '#5a4c3c', '#1d2024', '#6d6a5f', '#39465a'], HAIR: Tint[] = ['#2a1d15', '#14110f', '#5b3a22', '#8a6237', '#c9a66b', '#7d7a76', '#6e2f1b'], SKIN: Tint[] = ['#f1c7a5', '#e0a982', '#c98a62', '#a76b46', '#7a4a2e', '#553421']
const her = ['walk_woman', 'walk', 'walk_relaxed'], his = ['walk', 'walk_relaxed', 'walk_happy']
export const FIGURES: Figure[] = [
  { model: 'casual_f_1', often: 16, walk: her, run: 'run_woman', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'casual_m_1', often: 16, walk: his, run: 'run', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'casual_f_2', often: 15, walk: her, run: 'run_woman', tops: TOPS, legs: LEGS, hair: HAIR },
  { model: 'casual_m_2', often: 15, walk: his, run: 'run', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'teen_f', often: 9, walk: ['walk_happy', 'walk_woman'], run: 'run_woman', tops: TOPS, legs: LEGS, hair: HAIR }, { model: 'teen_m', often: 9, walk: ['walk_relaxed', 'walk_happy'], run: 'run', tops: TOPS, legs: LEGS, hair: HAIR },
  { model: 'agent_f', often: 6, walk: ['walk_woman', 'walk_formal'], run: 'run_woman', hair: HAIR }, { model: 'worker_m', often: 3, walk: ['walk_heavy', 'walk'], run: 'run' },
]
/** What one of them wears: rolled once, by the rules, for whoever is pulled out of a car keeps his face. */
export interface Dress { kind: number; top?: Tint; legs?: Tint; hair?: Tint; skin: Tint; scale: number; style: number }
export const dressFor = (figures: Figure[], kind: number, rng: Rng): Dress => { const f = figures[kind], of = (l?: Tint[]) => l && rng.pick(l); return { kind, top: of(f.tops), legs: of(f.legs), hair: of(f.hair), skin: rng.pick(SKIN), scale: rng.range(0.95, 1.05), style: rng.next() } }

/** The moves for each mood; for the first ones the walk of the figure stands in. */
const MOVES: Record<Exclude<Mood, 'walk'>, string[]> = { wait: ['idle', 'idle_look', 'idle_calm'], window: ['idle_look', 'think'], phone: ['phone'], chat: ['talk', 'idle_calm', 'nod', 'talk'], stare: ['idle_alert', 'point'], leap: ['dodge'], down: ['knockdown', 'fall_side'], rise: ['get_up'], angry: ['insult', 'angry'], cower: ['scared'], dead: ['die', 'fall_heap'] }
export const ALL_MOVES = [...new Set([...Object.values(MOVES).flat(), ...FIGURES.flatMap((f) => [...f.walk, f.run]), 'walk', 'walk_phone', 'sprint', 'drive', 'idle'])]

interface Seen { who: Person; dress: Dress; body?: Extra; mood?: Mood; walks: string }
export class Crowd {
  readonly extras: Extras; private seen = new Map<Person, Seen>(); private drivers = new Map<Shown, { body: Extra; hips: [number, number, number] }>()
  constructor(readonly g: Game, readonly figures: Figure[], readonly most: number) { this.extras = new Extras(g, figures.map((f) => f.model), most, ALL_MOVES) }
  has(who: Person) { return this.seen.has(who) }
  add(who: Person, dress: Dress) { const f = this.figures[dress.kind], body = this.extras.add(dress.kind, dress); if (body) body.scale = dress.scale; this.seen.set(who, { who, dress, body, walks: dress.style > 0.93 ? 'walk_phone' : f.walk[Math.floor(dress.style * 97) % f.walk.length] }) }
  remove(who: Person) { const s = this.seen.get(who); if (!s) return; if (s.body) this.extras.remove(s.body); this.seen.delete(who) }
  private move(s: Seen): void {
    const { who, body: b, dress: d } = s, x = this.extras; if (!b) return
    if (who.mood === 'walk') {
      const f = this.figures[d.kind], fast = who.v > 2.3, name = who.v < 0.12 ? 'idle' : fast ? who.v > 4.6 ? 'sprint' : f.run : s.walks; x.play(b, name, 0.22); const m = x.about(b.move); b.rate = m?.speed ? clamp(who.v / m.speed, 0.4, 1.9) : 1; s.mood = 'walk'; return
    }
    const l = MOVES[who.mood]; if (s.mood !== who.mood) { s.mood = who.mood; x.play(b, l[who.id % l.length], who.mood === 'leap' || who.mood === 'down' ? 0.08 : 0.25); if (who.mood === 'rise') b.rate = Math.max(0.6, (x.about('get_up')?.dur ?? 1.3) / who.long) } else if (who.mood === 'chat') { const k = (Math.floor(who.t / 2.6) + who.id) % l.length; x.play(b, l[k], 0.35) }
  }
  /** Before every picture: k is how far it is between two steps. */
  frame(dt: number, k: number, cars: Iterable<Shown>, dressOf: (o: Shown) => Dress | undefined, shapeOf: (o: Shown) => Shape) {
    const eyes = this.g.render.rigs.map((r) => r.three.position), x = this.extras
    for (const s of this.seen.values()) {
      const { who, body: b } = s; if (!b) continue; b.x = who.x0 + (who.x - who.x0) * k; b.y = who.y0 + (who.y - who.y0) * k; b.z = who.z0 + (who.z - who.z0) * k; b.yaw = who.yaw0 + wrapAngle(who.yaw - who.yaw0) * k; this.move(s)
      // They look at what goes on, at whom they talk to, and both ways before they cross.
      let to = 0; if (who.mood === 'stare' || who.mood === 'angry' || who.mood === 'chat' || who.mood === 'window') to = angleTo(b.yaw, Math.atan2(who.ex - b.x, who.ez - b.z)); else if (who.mood === 'wait') to = Math.sin(who.t * 1.3 + who.id) * 0.9; else if (who.mood === 'walk' && !who.walk.over && who.fear <= 0) to = Math.sin(who.gone * 0.35 + who.id * 2.1) * 0.35; b.look = damp(b.look, clamp(to, -1.1, 1.1), 4, dt)
    }
    // Whoever sits at the wheel: only where one can see him.
    const near = new Set<Shown>(); for (const o of cars) if (o.car && o.far < 55 && dressOf(o)) near.add(o); for (const [o, d] of this.drivers) if (!near.has(o)) { x.remove(d.body); this.drivers.delete(o) }
    for (const o of near) {
      let d = this.drivers.get(o); if (!d) { const w = dressOf(o)!, body = x.add(w.kind, w); if (!body) continue; x.play(body, 'drive', 0.01); body.scale = w.scale * 0.97; this.drivers.set(o, d = { body, hips: x.hips(w.kind, 'drive') }) } const at = shapeOf(o).meta.seat ?? [0.37, 0.5, 0], b = d.body, s = at.map((v, i) => v - d.hips[i] * b.scale), c = Math.cos(o.yaw), n = Math.sin(o.yaw)
      b.x = o.x + c * s[0] + n * s[2]; b.y = o.y + s[1]; b.z = o.z - n * s[0] + c * s[2]; b.yaw = o.yaw; b.look = damp(b.look, clamp(o.steer * 1.4, -0.7, 0.7), 5, dt)
    }
    void eyes; x.frame(dt)
  }
  dispose() { this.extras.dispose(); this.seen.clear(); this.drivers.clear() }
}
