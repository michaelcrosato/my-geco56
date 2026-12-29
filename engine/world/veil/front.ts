// What flies and is heard where the edge of a region runs: flames and embers, needles of ice, powder, spores, leaves. Only for eyes and ears: it looks at the places over which an edge has just gone (cells.ts), near whoever plays.
import { Vector3 } from 'three'
import type { Sound } from '../../audio/mixer'
import type { FxRecipeOptions } from '../../fx/recipe'
import type { Game } from '../../game'
import { fxRng } from '../../core/math'
import { SIDE, type Cells, type Tile } from './cells'
import type { Look } from './looks'

const DUST: NonNullable<FxRecipeOptions['layers']>[number] = { sprite: 'puff', count: 2, shape: 'disc', r: 0.5, go: 'up', spread: 1.2, speed: [0.2, 0.8], drag: 1.6, wind: 0.8, life: [0.8, 1.6], size: [0.25, 1.2], alpha: [[0, 0], [0.2, 0.4], [1, 0]], wear: [0.1, 0.8], spin: 0.5 }
const EDGES: Record<string, FxRecipeOptions> = {
  _edge_char: { color: '#ff8a2a', layers: [
    { sprite: 'flame', count: 3, delay: [0, 0.25], life: [0.4, 0.85], turn: 'up', tall: 1.6, shape: 'disc', r: 0.45, go: 'up', spread: 0.3, speed: [0.5, 1.3], size: [[0, 0.28], [0.3, 0.62], [1, 0.2]], power: [[0, 1.4], [0.5, 1.1], [1, 0.5]], color: ['#ff8112', '#f4500a', '#ffb52e'], core: '#ffc04a', wear: [[0, 0.12], [0.4, 0.05], [1, 0.95]], alpha: [[0, 0], [0.12, 0.95], [1, 0.9]], rough: 0.55, drift: 1.8, warp: 0.7, add: 0.2, rot: [-0.2, 0.2] },
    { swarm: 'dot', count: 9, shape: 'disc', r: 0.5, go: 'up', spread: 0.6, speed: [0.8, 2.8], life: [0.8, 2.6], drag: 0.6, gravity: -0.5, swirl: 8, wind: 1, size: [[0, 0.01], [0.15, 0.024], [1, 0.008]], power: [[0, 2.8], [0.6, 1.8], [1, 0]], add: 0.35, colors: ['#ffa040', '#ff4a10', '#a81a04'] },
    { sprite: 'wisp', count: 1, delay: [0.2, 0.5], shape: 'disc', r: 0.3, h: 0.5, go: 'up', spread: 0.3, speed: [0.7, 1.3], drag: 0.4, wind: 1, life: [1.4, 2.6], size: [0.4, 1.7], color: ['#3a3634', '#6a6664'], alpha: [[0, 0], [0.25, 0.3], [1, 0]], spin: 0.4 }] },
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

export class Front {
  private due = 0; private sound?: Sound; private knock = 0; private readonly near: Tile[] = []; private readonly heard = new Vector3(); /** What flies at its edge: a look of one's own that covers things throws dust. */ private readonly kind: string
  constructor(readonly g: Game, private readonly look: Look) { this.kind = look.kind === 'plain' && look.cover[1] ? 'powder' : look.kind }
  /** Has the shaders of its effects ready before an edge runs. */
  ready() { const s = this.g.fx?.system; if (s) for (const k in EDGES) if (!s.recipes.has(k)) s.define(k, EDGES[k], true); for (const k of [`_edge_${this.kind}`, '_edge_gone']) if (k in EDGES) this.g.fx?.(k, [0, -9e3, 0], { sfx: false, light: false }) }
  frame(c: Cells, dt: number) {
    const { g, near, look } = this, { eyes, quality } = g.render, half = c.side / 2; near.length = 0; for (const t of c.edges) { if (c.now - t.hot > 24) { c.edges.delete(t); continue } _p.set(c.x0 + (t.key % c.n) * c.side + half, 0, c.z0 + Math.floor(t.key / c.n) * c.side + half); _p.y = this.ground(_p.x, _p.z); if (eyes.looks(_p) < FAR + half * 1.5) near.push(t) }
    if (!near.length) { this.quiet(); return } this.due += dt * (RATE[quality.name] ?? 20) * Math.min(1, near.length / 3); let best = Infinity
    for (let i = Math.floor(this.due); i > 0; i--) {
      const at = this.place(c, near[Math.floor(fxRng.next() * near.length)]); if (!at) continue; const far = eyes.looks(_p); if (far < best) { best = far; this.heard.copy(_p) }
      const [hue, much] = at > 0 ? look.edge : look.gone, name = at > 0 ? `_edge_${this.kind}` : '_edge_gone'; if (!(name in EDGES) || at < 0 && !much) continue; g.fx?.(name, _p, { color: at < 0 || look.kind === 'veins' || look.kind === 'moss' ? hue : look.kind === 'char' ? undefined : look.cover[0], sfx: false, light: false, scale: at > 0 && look.kind === 'char' ? 0.8 + fxRng.next() * 0.7 : 1 })
    } this.due %= 1; if (best < Infinity) this.hear(dt)
  }
  /** A place over which the edge went a moment ago, into _p: above 0 it came, below 0 it went, 0 if none was found. */
  private place(c: Cells, t: Tile): number { for (let i = 0; i < 24; i++) { const k = Math.floor(fxRng.next() * SIDE * SIDE), w = t.when[k]; if (!w || c.now - Math.abs(w) > 14) continue; _p.x = c.x0 + ((t.key % c.n) * SIDE + (k & 31) + fxRng.next()) * c.cell; _p.z = c.z0 + (Math.floor(t.key / c.n) * SIDE + (k >> 5) + fxRng.next()) * c.cell; _p.y = this.ground(_p.x, _p.z) + 0.04; return w } return 0 }
  /** The ground, without asking anything solid: this is only a picture. */
  private ground(x: number, z: number) { const { g } = this, y = g.terrainHeight?.(x, z); if (y !== undefined) return Math.max(y, g._iced?.(x, z) ?? -Infinity); return ((g as any)._levels?.() as { origin: Vector3 }[] | undefined)?.[0]?.origin.y ?? 0 }
  private hear(dt: number) {
    const h = HEARD[this.look.kind], { g } = this; if (!h) return; if (h.every) { if ((this.knock -= dt) > 0) return; this.knock = h.every * (0.5 + fxRng.next()); g.sfx?.(h.name, { at: this.heard.clone(), volume: h.volume, pitch: h.pitch * (0.85 + fxRng.next() * 0.3), range: 24, bus: 'ambience' } as object); return }
    if (this.sound?.playing) this.sound.set({ at: this.heard }); else this.sound = g.sfx?.(h.name, { at: this.heard.clone(), loop: true, volume: h.volume, pitch: h.pitch, range: 26, fade: 0.6, bus: 'ambience' } as object)
  }
  quiet() { this.sound?.stop(0.8); this.sound = undefined }
}
