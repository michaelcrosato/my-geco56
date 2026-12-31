// What flies and is heard where the edge of a region runs: flames and embers, needles of ice, powder, spores, leaves. Only for eyes and ears: it looks at the places over which an edge has just gone (cells.ts), near whoever plays.
import { Vector3 } from 'three'
import type { Sound } from '../../audio/mixer'
import type { FxRecipeOptions } from '../../fx/recipe'
import type { Game } from '../../game'
import { clamp, fxRng } from '../../core/math'
import type { Lamp } from '../../render/renderer'
import { SIDE, type Cells, type Tile } from './cells'
import type { Look } from './looks'

/** The colour of common fire, as looks.ts has it: its flames have colours of their own. */ const FIRE = '#ff5a14'
const DUST: NonNullable<FxRecipeOptions['layers']>[number] = { sprite: 'puff', count: 2, shape: 'disc', r: 0.5, go: 'up', spread: 1.2, speed: [0.2, 0.8], drag: 1.6, wind: 0.8, life: [0.8, 1.6], size: [0.25, 1.2], alpha: [[0, 0], [0.2, 0.4], [1, 0]], wear: [0.1, 0.8], spin: 0.5 }
const EDGES: Record<string, FxRecipeOptions> = {
  // Flames that stand on a spot for as long as it burns, with sparks; and beside some of them low smoke, which glows from below and drifts away with the wind.
  _edge_char: { color: '#ff8a2a', warm: true, layers: [
    { sprite: 'flame', rate: 10, life: [0.5, 0.95], turn: 'up', tall: 1.7, shape: 'disc', r: 0.8, go: 'up', spread: 0.3, speed: [0.5, 1.3], size: [[0, 0.34], [0.3, 0.78], [1, 0.26]], power: [[0, 1.3], [0.5, 1.05], [1, 0.5]], color: ['#ff8112', '#f4500a', '#a81604'], core: '#ff9a1f', wear: [[0, 0.12], [0.4, 0.05], [1, 0.95]], alpha: [[0, 0], [0.12, 0.95], [1, 0.9]], rough: 0.55, drift: 1.8, warp: 0.7, add: 0.14, rot: [-0.2, 0.2] },
    { sprite: 'flame', rate: 7, life: [0.32, 0.6], turn: 'up', tall: 1.5, shape: 'disc', r: 0.65, go: 'up', spread: 0.3, speed: [0.4, 1], size: [[0, 0.24], [0.3, 0.44], [1, 0.12]], power: [[0, 2], [1, 1.3]], color: ['#ffc53d', '#ff9a1c'], core: '#fff0ae', wear: [[0, 0.1], [0.4, 0.04], [1, 0.9]], alpha: [[0, 0], [0.15, 0.95], [1, 0.9]], rough: 0.5, drift: 1.8, warp: 0.6, add: 0.42, near: 0.1, rot: [-0.16, 0.16] },
    { swarm: 'dot', rate: 16, shape: 'disc', r: 0.8, go: 'up', spread: 0.6, speed: [0.8, 2.8], life: [0.6, 1.4], drag: 0.6, gravity: -0.5, swirl: 8, wind: 1, size: [[0, 0.01], [0.15, 0.024], [1, 0.008]], power: [[0, 2.8], [0.6, 1.8], [1, 0]], add: 0.35, colors: ['#ffa040', '#ff4a10', '#a81a04'] }] },
  _edge_haze: { color: '#57504c', warm: true, layers: [{ sprite: 'puff', rate: 3, shape: 'disc', r: 1.6, h: 0.6, go: 'up', spread: 0.5, speed: [0.4, 1], drag: 0.5, wind: 1, life: [1.8, 3.2], size: [[0, 0.5], [0.3, 1.5], [1, 3.4]], color: ['#2f2b29', '#7d7773'], alpha: [[0, 0], [0.18, 0.34], [0.5, 0.22], [1, 0]], heat: [0.32, 0.05, 0, 0], wear: [0.05, 0.6], spin: 0.3, away: 2.5 }] },
  // The same for whoever flies over the land: tongues of flame as large as they have to be to be seen, and smoke, by which one finds a fire from the other end.
  _edge_blaze: { color: '#ff8a2a', layers: [{ sprite: 'flame', count: 2, delay: [0, 0.5], life: [0.6, 1.1], turn: 'up', tall: 1.5, shape: 'disc', r: 0.8, go: 'up', spread: 0.25, speed: [0.3, 0.8], size: [[0, 0.3], [0.3, 0.8], [1, 0.25]], power: [[0, 1.6], [0.5, 1.3], [1, 0.5]], color: ['#ff8112', '#f4500a', '#ffb52e'], core: '#ffc04a', wear: [[0, 0.12], [0.4, 0.05], [1, 0.95]], alpha: [[0, 0], [0.12, 0.95], [1, 0.9]], rough: 0.55, drift: 1.4, warp: 0.6, add: 0.25, rot: [-0.2, 0.2] }] },
  _edge_smoke: { color: '#57504c', layers: [{ sprite: 'puff', rate: 1.8, shape: 'disc', r: 2.5, h: 2, go: 'up', spread: 0.16, speed: [4, 5.5], drag: 0.03, wind: 0.25, life: [11, 16], size: [[0, 4], [0.15, 11], [1, 32]], color: ['#3e3936', '#a09b96'], alpha: [[0, 0], [0.04, 0.55], [0.45, 0.34], [1, 0]], wear: [0.02, 0.45], spin: 0.1, away: 16 }] },
  _edge_crystal: { color: '#dff2ff', layers: [
    { swarm: 'snow', count: 14, shape: 'disc', r: 0.5, go: 'up', spread: 1.2, speed: [0.3, 1.6], gravity: 1.6, drag: 1.5, life: [0.6, 1.6], size: 0.018, color: '#ffffff' }, { sprite: 'glint', count: 2, delay: [0, 0.5], life: [0.25, 0.5], shape: 'disc', r: 0.6, h: 0.1, size: [0, 0.2, 0], power: 2.4, color: '#bfe9ff', core: '#ffffff', alpha: 1 },
    { sprite: 'wisp', count: 1, shape: 'disc', r: 0.4, go: 'any', speed: [0.1, 0.4], life: [0.9, 1.7], size: [0.4, 1.3], color: '#e4f4ff', power: 0.25, lit: 1, add: 0, alpha: [0, 0.22, 0], wind: 0.6 }] },
  _edge_powder: { color: '#b8b4b0', layers: [DUST, { swarm: 'dust', count: 14, shape: 'disc', r: 0.5, go: 'up', spread: 1.4, speed: [0.3, 1.5], life: [0.6, 1.8], size: 0.016 }] },
  _edge_cracked: { color: '#c8ac7c', layers: [DUST, { swarm: 'dust', count: 10, shape: 'disc', r: 0.5, go: 'up', spread: 1.4, speed: [0.3, 1.2], life: [0.6, 1.6], size: 0.014 }] },
  _edge_veins: { color: '#d45cff', layers: [
    { swarm: 'dot', count: 6, shape: 'disc', r: 0.5, go: 'up', spread: 0.8, speed: [0.3, 1.2], life: [0.9, 2.2], drag: 0.8, gravity: -0.4, swirl: 5, size: [[0, 0.012], [0.2, 0.03], [1, 0.008]], power: [[0, 2.6], [0.7, 1.6], [1, 0]], add: 0.3 }, { sprite: 'puff', count: 1, shape: 'disc', r: 0.4, go: 'up', spread: 1, speed: [0.15, 0.5], drag: 1, life: [1, 2], size: [0.3, 1.1], color: ['#3a1a48', '#5a2a70'], alpha: [[0, 0], [0.25, 0.4], [1, 0]], wear: [0.05, 0.7], spin: 0.4 }] },
  _edge_moss: { color: '#c8ff7a', layers: [
    { swarm: 'dot', count: 5, shape: 'disc', r: 0.6, go: 'up', spread: 0.9, speed: [0.3, 1.1], life: [0.9, 2], drag: 0.9, gravity: -0.3, swirl: 4, size: [[0, 0.01], [0.2, 0.026], [1, 0.008]], power: [[0, 2.4], [0.7, 1.5], [1, 0]], add: 0.3 }, { swarm: 'petal', count: 3, shape: 'disc', r: 0.5, go: 'up', spread: 1, speed: [0.8, 2], gravity: 2, drag: 1.6, wind: 0.8, life: [1.6, 3], colors: ['#8fd04a', '#ffd9e8', '#ffffff', '#cfe86a'] }] },
  // A region that is driven back: light in the colour of that edge.
  _edge_gone: { color: '#ffb45a', layers: [
    { swarm: 'dot', count: 8, shape: 'disc', r: 0.6, go: 'up', spread: 0.6, speed: [0.6, 2.2], life: [0.6, 1.6], drag: 0.8, gravity: -0.6, swirl: 6, size: [[0, 0.012], [0.2, 0.03], [1, 0.008]], power: [[0, 3.2], [0.6, 2], [1, 0]], add: 0.35 }, { sprite: 'glint', count: 1, delay: [0, 0.3], life: [0.2, 0.45], shape: 'disc', r: 0.5, h: 0.2, size: [0, 0.24, 0], power: 2.6, core: '#ffffff', alpha: 1 }] },
}
/** What is heard while it runs: a loop that keeps to the nearest place, or knocks now and then. */
const HEARD: Partial<Record<Look['kind'], { name: string; volume: number; pitch: number; every?: number }>> = { char: { name: 'fire', volume: 0.7, pitch: 1 }, crystal: { name: 'ice', volume: 0.16, pitch: 1.7, every: 0.35 }, veins: { name: 'bubbles', volume: 0.3, pitch: 0.55 }, moss: { name: 'rub_leaves', volume: 0.35, pitch: 0.9 }, powder: { name: 'footstep_snow', volume: 0.12, pitch: 0.7, every: 0.3 } }
const RATE: Record<string, number> = { low: 4, medium: 12, high: 24, ultra: 30 }, FAR = 38, _p = new Vector3()
/** So many spots with flames there are near the eyes at once, and lamps that carry their light on to whatever stands beside them. */ const SPOTS: Record<string, number> = { low: 9, medium: 22, high: 42, ultra: 64 }, LAMPS: Record<string, number> = { low: 1, medium: 2, high: 3, ultra: 4 }
/** Somewhere that flames stand, until a step. */ interface Spot { x: number; y: number; z: number; until: number; /** On a roof. */ high?: boolean }
/** Flames a second for those farther off, and how many metres away they are still seen; from how far smoke is. */ const BLAZE: Record<string, number> = { low: 9, medium: 20, high: 36, ultra: 48 }, SEEN = 1600, SMOKE = 5000

export class Front {
  private due = 0; private sound?: Sound; private knock = 0; private readonly near: Tile[] = []; private readonly far: Tile[] = []; private burn = 0; /** Where smoke rises, and for how much longer. */ private readonly vents: { at: Vector3; left: number }[] = []; private readonly heard = new Vector3(); private readonly spots: Spot[] = []; /** The last step whose fires have been looked for. */ private seen = 0; private readonly lamps: { lamp: Lamp; to?: Spot }[] = []; private turn = 0; private puffs = 0; /** How many of the spots are on roofs. */ private high = 0; /** What flies at its edge: a look of one's own that covers things throws dust. */ private readonly kind: string
  /** floor: how high it lies at a place, without asking anything solid, for this is only a picture. */
  constructor(readonly g: Game, private readonly look: Look, private readonly floor: (x: number, z: number) => number) { this.kind = look.kind === 'plain' && look.cover[1] ? 'powder' : look.kind }
  /** Has the shaders of its effects ready before an edge runs. */
  ready() { const s = this.g.fx?.system; if (s) for (const k in EDGES) if (!s.recipes.has(k)) s.define(k, EDGES[k], true); for (const k of [`_edge_${this.kind}`, '_edge_gone', ...(this.kind === 'char' ? ['_edge_haze', '_edge_blaze', '_edge_smoke'] : [])]) if (k in EDGES) this.g.fx?.(k, [0, -9e3, 0], { sfx: false, light: false }) }
  /** burns: steps for which flames stand at a place, as the rules have it (Veil.front). */
  frame(c: Cells, dt: number, burns: number) {
    const { g, near, far: afar, look } = this, { eyes, quality } = g.render, half = c.side / 2, char = look.kind === 'char'; near.length = afar.length = 0; for (const t of c.edges) { if (c.now - t.hot > 24) { c.edges.delete(t); continue } _p.set(c.x0 + (t.key % c.n) * c.side + half, 0, c.z0 + Math.floor(t.key / c.n) * c.side + half); _p.y = this.about(_p.x, _p.z); const d = eyes.looks(_p); if (d < FAR + half * 1.5) near.push(t); else if (char && d < SMOKE) afar.push(t) }
    if (char) { this.blaze(c, dt); this.flames(c, burns); this.shines(dt); if (this.spots.length) this.hear(dt); else this.sound = void this.sound?.stop(0.8); return }
    if (!near.length) { this.quiet(); return } this.due += dt * (RATE[quality.name] ?? 20) * Math.min(1, near.length / 3); let best = Infinity
    for (let i = Math.floor(this.due); i > 0; i--) {
      const at = this.place(c, near[Math.floor(fxRng.next() * near.length)]); if (!at) continue; const far = eyes.looks(_p); if (far < best) { best = far; this.heard.copy(_p) }
      const [hue, much] = at > 0 ? look.edge : look.gone, name = at > 0 ? `_edge_${this.kind}` : '_edge_gone'; if (!(name in EDGES) || at < 0 && !much) continue; g.fx?.(name, _p, { color: at < 0 || look.kind === 'veins' || look.kind === 'moss' ? hue : look.cover[0], sfx: false, light: false })
    } this.due %= 1; if (best < Infinity) this.hear(dt)
  }
  /** Flames stand all along the edge of a fire near the eyes, one beside the other: each on its own spot, until that has burnt out. Farther off there are fewer, and larger ones. */
  private flames(c: Cells, burns: number) {
    const { g, near, spots, look } = this, { eyes, quality } = g.render, { now, cell } = c, from = Math.max(this.seen, now - burns), most = SPOTS[quality.name] ?? 60; for (let i = spots.length; i--;) if (spots[i].until <= now) { if (spots[i].high) this.high--; spots[i] = spots[spots.length - 1]; spots.pop() } if (now <= this.seen) return; this.seen = now
    for (const t of near) {
      if (t.hot <= from) continue; const u = t.key % c.n * SIDE, v = Math.floor(t.key / c.n) * SIDE; for (let k = 0; k < SIDE * SIDE; k++) {
        const w = t.when[k]; if (w <= from) continue; const i = u + (k & 31), j = v + (k >> 5), lot = (i * 0.7548776662 + j * 0.569840291) % 1 /* spread evenly over the land, and always the same */; if (lot * 0.675 > cell * cell) continue; _p.set(c.x0 + (i + fxRng.next()) * cell, 0, c.z0 + (j + fxRng.next()) * cell); _p.y = this.floor(_p.x, _p.z) + 0.04; const d = eyes.looks(_p); if (d > FAR + 8 || d > 14 && !eyes.sees(_p.x, _p.y, _p.z, 2)) continue
        // How fast the edge went by there, and so how many metres of it burn behind each other: the faster, the farther they stand apart.
        const a = k & 31 ? t.when[k - 1] : 0, b = (k & 31) < 31 ? t.when[k + 1] : 0, e = k > 31 ? t.when[k - 32] : 0, f = k < 992 ? t.when[k + 32] : 0, lag = (p: number, q: number) => Math.max(p > now - 400 ? w - p : 0, q > now - 400 ? w - q : 0), x = lag(a, b), y = lag(e, f), wide = clamp(cell * burns / Math.max(1, Math.sqrt(x * x + y * y)), 0.5, 16), gap = 1.35 + 2.6 * Math.min(1, d / FAR) ** 1.5
        if (lot * 6 < cell * cell) this.roof(_p, now); if (lot * gap * wide > cell * cell || spots.length >= most + this.high) continue; const left = w + burns - now; spots.push({ x: _p.x, y: _p.y, z: _p.z, until: w + burns }); if (this.puffs++ % 3 === 0) g.fx?.('_edge_haze', _p, { seconds: Math.max(0.2, left / 60) * (0.8 + 0.4 * fxRng.next()), sfx: false, light: false }); g.fx?.('_edge_char', _p, { color: look.edge[0] === FIRE ? undefined : look.edge[0], seconds: Math.max(0.2, left / 60) * (0.9 + 0.2 * fxRng.next()), sfx: false, light: false, scale: (0.65 + fxRng.next() * 0.7) * (1 + 0.5 * Math.min(1, d / FAR)) })
      }
    }
  }
  /** What stands over a place that has caught fire burns as well, and for longer than the grass before it: the roof of a house, the top of a trunk. */
  private roof({ x, y, z }: Vector3, now: number) {
    const { g, look } = this, { physics: ph } = g; if (ph.dirty || this.high >= (g.render.quality.name === 'low' ? 5 : 16)) return; const h = ph.ground(x, z, y + 40); if (!h || h.y < y + 1.8 || (h.entity as { mover?: unknown } | undefined)?.mover) return
    const seconds = 6 + fxRng.next() * 6, at: [number, number, number] = [x, h.y, z]; this.spots.push({ x, y: h.y, z, until: now + seconds * 60, high: true }); this.high++; g.fx?.('_edge_char', at, { color: look.edge[0] === FIRE ? undefined : look.edge[0], seconds, sfx: false, light: false, scale: 1.2 + fxRng.next() * 0.8 }); g.fx?.('_edge_haze', at, { seconds, sfx: false, light: false, scale: 1.4 })
  }
  /** The light of the flames falls on whatever stands beside them: a few lamps keep to those that are nearest to whoever looks on. No rule knows of them. */
  private shines(dt: number) {
    const { g, spots, lamps, look } = this, { eyes, quality } = g.render, most = LAMPS[quality.name] ?? 3; if (this.turn++ % 6 === 0) {
      const far = (s: Spot) => eyes.looks(_p.set(s.x, s.y, s.z)), list = spots.map((s) => ({ s, d: far(s) })).filter((q) => q.d < 30).sort((a, b) => a.d - b.d), taken: Spot[] = []; for (const { s } of list) if (taken.length < most && taken.every((q) => (q.x - s.x) ** 2 + (q.z - s.z) ** 2 > 36)) taken.push(s)
      for (const l of lamps) l.to = undefined; for (const s of taken) { // whoever is nearest goes there, so none has far to go
        let best: { lamp: Lamp; to?: Spot } | undefined, d = Infinity; for (const l of lamps) if (!l.to) { const e = (l.lamp.pos.x - s.x) ** 2 + (l.lamp.pos.z - s.z) ** 2; if (e < d) { d = e; best = l } } if (!best || d > 25 && lamps.length < most) { const lamp = g.light({ pos: [s.x, s.y + 0.9, s.z], power: 0, range: 12, flicker: 0.5, color: look.edge[0] === FIRE ? '#ff9a4a' : look.edge[0] }); lamp._looks = true; lamps.push(best = { lamp }) } best.to = s
      }
    }
    const k = 1 - Math.exp(-dt * 5); for (const { lamp, to } of lamps) { if (to) { const d = (lamp.pos.x - to.x) ** 2 + (lamp.pos.z - to.z) ** 2; if (lamp.power < 0.03) lamp.pos.set(to.x, to.y + 0.9, to.z); else if (d < 64) lamp.pos.lerp(_p.set(to.x, to.y + 0.9, to.z), k) } const near = to && (lamp.pos.x - to.x) ** 2 + (lamp.pos.z - to.z) ** 2 < 64; lamp.power += ((near ? 1.5 : 0) - lamp.power) * k; lamp.enabled = lamp.power > 0.02 }
    let best = Infinity; for (const s of spots) { const d = eyes.looks(_p.set(s.x, s.y, s.z)); if (d < best) { best = d; this.heard.copy(_p) } }
  }
  /** A fire that burns farther away than the sparks at its edge can be told apart. */
  private blaze(c: Cells, dt: number) {
    const { g, near, far, vents } = this, { eyes, quality } = g.render, all = near.length + far.length; if (!all) { vents.length = 0; return }
    for (this.burn += dt * Math.min(BLAZE[quality.name] ?? 30, far.length * 3.5); this.burn >= 1; this.burn--) { if (this.place(c, far[Math.floor(fxRng.next() * far.length)]) <= 0 || !eyes.sees(_p.x, _p.y, _p.z, 12)) continue; const d = eyes.looks(_p); if (d < SEEN) g.fx?.('_edge_blaze', _p, { sfx: false, light: false, scale: clamp(d / 40, 1, 9) * (0.6 + fxRng.next() * 0.7) }) }
    // Smoke stands in columns: a place that has begun to smoke goes on with it for some seconds.
    const low = quality.name === 'low', n = Math.min(low ? 3 : 6, Math.ceil(all / 3)); for (let i = 0; i < Math.max(n, vents.length); i++) {
      const v = vents[i] ??= { at: new Vector3(), left: 0 }; if ((v.left -= dt) > 0 || i >= n) continue; const q = Math.min(all - 1, Math.floor((i + fxRng.next()) / n * all)); if (this.place(c, q < near.length ? near[q] : far[q - near.length]) <= 0) continue; v.at.copy(_p); v.left = 4 + fxRng.next() * 5
      g.fx?.('_edge_smoke', v.at, { sfx: false, seconds: v.left, amount: low ? 0.5 : 1, scale: (0.7 + Math.min(0.8, all / 40) + fxRng.next() * 0.3) * clamp(eyes.looks(v.at) / 450, 1, 3) /* it is the sign by which one finds it */ })
    }
  }
  /** A place over which the edge went a moment ago, into _p: above 0 it came, below 0 it went, 0 if none was found. Flames stand on what has caught fire within the last second, all along it. */
  private place(c: Cells, t: Tile): number { const char = this.look.kind === 'char'; for (let i = 0, k = Math.floor(fxRng.next() * SIDE * SIDE); i < (char ? SIDE * SIDE : 24); i++) { k = char ? (k + 389) % (SIDE * SIDE) : Math.floor(fxRng.next() * SIDE * SIDE); const w = t.when[k]; if (!w || c.now - Math.abs(w) > (char ? 50 : 14)) continue; _p.x = c.x0 + ((t.key % c.n) * SIDE + (k & 31) + fxRng.next()) * c.cell; _p.z = c.z0 + (Math.floor(t.key / c.n) * SIDE + (k >> 5) + fxRng.next()) * c.cell; _p.y = this.about(_p.x, _p.z) + 0.04; if (this.g.render.eyes.looks(_p) < 160) _p.y = this.floor(_p.x, _p.z) + 0.04; return w } return 0 }
  /** How high it lies there, more or less: an edge may run for kilometres, and only what is near by is looked at closely. */
  private about(x: number, z: number) { return this.g._aboutHeight?.(x, z) ?? this.floor(x, z) }
  private hear(dt: number) {
    const h = HEARD[this.look.kind], { g } = this; if (!h) return; if (h.every) { if ((this.knock -= dt) > 0) return; this.knock = h.every * (0.5 + fxRng.next()); g.sfx?.(h.name, { at: this.heard.clone(), volume: h.volume, pitch: h.pitch * (0.85 + fxRng.next() * 0.3), range: 24, bus: 'ambience' } as object); return }
    if (this.sound?.playing) this.sound.set({ at: this.heard }); else this.sound = g.sfx?.(h.name, { at: this.heard.clone(), loop: true, volume: h.volume, pitch: h.pitch, range: 26, fade: 0.6, bus: 'ambience' } as object)
  }
  quiet() { this.sound?.stop(0.8); this.sound = undefined }
  /** It is over: its lamps go with it. */ end() { this.quiet(); for (const { lamp } of this.lamps.splice(0)) lamp.remove(); this.spots.length = this.high = 0 }
}
