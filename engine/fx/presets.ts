// The built-in effects. Every one is a plain recipe, so any of them can be copied into a game and changed.
// Sizes suit a person 1.8 m tall. power 1 is as bright as sunlit white, 3 glows strongly and keeps its colour, above 6 burns white.
import type { FxCurve, FxLayerOptions as L, FxRange, FxRecipeOptions } from './recipe'

// ---- building blocks ----
/** A soft flash of light. */
const flash = (color: string, size: number, power = 2.4, life = 0.16, o: L = {}): L => ({ sprite: 'glow', life, size: [size * 0.6, size], power: [power, 0], color, vary: 0, near: 0.3, ...o })
/** A spiky star of light. */
const flare = (color: string, size: number, power = 4, life = 0.12, o: L = {}): L => ({ sprite: 'flare', life, size: [size * 0.5, size], power: [power, power * 0.5], color, core: '#ffffff', vary: 0.1, near: 0.4, ...o })
const ring = (color: string, size: number, power = 2, life = 0.28, o: L = {}): L => ({ sprite: 'ring', life, size: [size * 0.2, size], power: [power, power * 0.3], color, wear: [0, 0.9], vary: 0, near: 0.2, ...o })
/** Fine sparks that skip over whatever they hit. Where all of them begin they would be one white blot, so they get bright on their way. */
const sparks = (color: string[], count: number, speed: FxRange, o: L = {}): L => ({ swarm: 'spark', count, life: [0.22, 0.75], speed, drag: 1.7, gravity: 11, bounce: 0.42, size: [0.018, 0.009], stretch: 0.026, power: [[0, 7], [0.5, 4.5], [1, 0.6]], alpha: [[0, 0.3], [0.3, 1], [0.8, 1], [1, 0]], color, ...o })
/** Orange, not white, and it covers a bright sky instead of adding to it. */
const EMBER: L = { power: [[0, 2.6], [0.6, 1.8], [1, 0]], add: 0.35 }
/** For sparks whose colour matters more than their heat. */
const TINTED: FxCurve = [[0, 4.5], [0.3, 2.6], [1, 0.5]]
/** The same for cartoons: a few thick strokes. */
const strokes = (color: string[], count: number, speed: FxRange, o: L = {}): L => ({ sprite: 'spark', count, life: [0.22, 0.6], speed, drag: 2.2, gravity: 11, size: [[0, 0.09], [1, 0.025]], stretch: 0.045, power: [[0, 5], [0.6, 3.5], [1, 0.4]], color, ...o })
/** Crumbs of the ground or of what breaks: they jump, skip and lie there for a moment. */
const grit = (color: string | string[], count: number, size: number, speed: FxRange, o: L = {}): L => ({ swarm: 'shard', count, size, speed, go: 'up', spread: 1.8, life: [0.9, 2.2], ...(Array.isArray(color) ? { colors: color } : { color }), ...o })
/** Dust pushed outwards along the ground. */
const sweep = (color: string, count: number, size: number, speed: FxRange, o: L = {}): L => ({ sprite: 'puff', count, shape: 'ring', r: 0.3, go: 'flat', spread: 0.3, speed, drag: 4.5, life: [0.5, 1], size: [size * 0.35, size], color, alpha: [[0, 0.8], [0.4, 0.5], [1, 0]], wear: [0.05, 0.7], gravity: -0.3, spin: 0.6, ...o })
const cloud = (color: string | string[], count: number, size: number, speed: FxRange, o: L = {}): L => ({ sprite: 'puff', count, speed, drag: 4, life: [0.5, 1.1], size: [size * 0.35, size], color, alpha: [[0, 0.85], [0.4, 0.6], [1, 0]], wear: [0.02, 0.7], gravity: -0.5, spin: 0.5, ...o })
const glints = (color: string, count: number, r: number, size: number, o: L = {}): L => ({ sprite: 'glint', count, delay: [0, 0.5], life: [0.25, 0.5], shape: 'ball', r, size: [0, size, 0], power: 3, color, core: '#ffffff', spin: 1.5, alpha: 1, ...o })
/** Points of light that drift. */
const motes = (color: string | string[], o: L): L => ({ swarm: 'dot', life: [0.8, 1.6], size: [[0, 0.012], [0.2, 0.03], [1, 0.01]], power: [[0, 3.4], [0.7, 2.6], [1, 0]], color, drag: 1.2, swirl: 5, ...o })
const pieces = (mesh: L['mesh'], color: string | string[], count: number, size: number, speed: FxRange, o: L = {}): L => ({ mesh, count, size, ...(Array.isArray(color) ? { colors: color } : { color }), life: [1.1, 2], go: 'up', spread: 1.7, speed, keep: true, ...o })
// What comes out of realistic bodies: small, dark and soon on the floor. Nothing round, nothing bright.
const mistOf = (color: string, a: number): L => ({ sprite: 'wisp', count: 8, go: 'dir', spread: 1, speed: [0.4, 2.4], drag: 5, life: [0.3, 0.75], size: [0.1, 0.5], color, alpha: [[0, a], [1, 0]] })
const dustOf = (color: string, a: number): L => ({ sprite: 'wisp', count: 4, go: 'dir', spread: 0.8, speed: [0.1, 0.5], gravity: 0.5, drag: 2, life: [1.2, 2.4], size: [0.14, 0.6], color, alpha: [[0, 0], [0.15, a], [0.5, a * 0.5], [1, 0]] })
const dropsOf = (color: string, stain: string, count: number, size = 0.014): L => ({ sprite: 'drop', count, turn: 'along', stretch: 0.012, tall: 1.4, go: 'dir', spread: 1.3, speed: [0.8, 3.4], lift: [0.1, 1.3], gravity: 17, drag: 0.6, life: [0.8, 1.4], size, vary: 0.6, color, alpha: 1, land: { decal: 'splat', size: size * 16, vary: 0.8, life: [40, 60], color: stain, alpha: [[0, 0.95], [0.9, 0.85], [1, 0]] } })
const chipsOf = (mesh: 'splinter' | 'rock', count: number, size: number, color: string[]): L => ({ mesh, count, size, vary: 0.8, color, go: 'dir', spread: 1.5, speed: [1, 4.4], life: [14, 22] })
const grainsOf = (color: string, count: number, power?: number): L => ({ swarm: 'dust', count, go: 'dir', spread: 1.6, speed: [0.8, 3.6], life: [0.6, 2.4], size: 0.007, vary: 0.6, color, ...(power ? { power, lit: 0 } : {}) })
const scorch = (size: number, seconds = 14): L => ({ decal: 'scorch', size: [size * 0.75, size], life: seconds, alpha: [[0, 0], [0.01, 0.9], [0.7, 0.8], [1, 0]], color: '#4d4842', keep: true })
/** What jumps up where something falls into water: a crown that widens, and the drops that shoot up in its middle right after. */
const CROWN: L[] = [
  { swarm: 'drop', count: 330, shape: 'ring', r: 0.28, go: 'out', speed: [0.5, 2.3], lift: [2.2, 5.4], life: [0.9, 1.5], size: 0.026, color: '#d8f0ff', away: 3 }, { swarm: 'drop', count: 130, delay: [0.1, 0.28], shape: 'disc', r: 0.09, go: 'up', spread: 0.24, speed: [2.6, 6.8], life: [0.9, 1.6], size: 0.032, color: '#d8f0ff', away: 3 },
  { sprite: 'puff', count: 14, shape: 'ring', r: 0.3, go: 'up', spread: 1.2, speed: [1.2, 3.4], gravity: 5, drag: 2, life: [0.3, 0.65], size: [0.18, 0.65], color: '#ffffff', alpha: [0.5, 0], wear: [0.1, 0.9], away: 3 },
]
const FADE: FxCurve = [[0, 0], [0.12, 1], [0.6, 1], [1, 0]]
const SMOKE = ['#453b37', '#6b625d', '#8a837f'], FIRE = { core: '#ffbe3c', deep: '#f2380a' }, HOT = ['#ffa83a', '#ff6a14', '#ff2f06'], PARTY = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4cc9f0', '#b27bff', '#ff8c42']
/** Fire that turns into smoke. */
const blast = (count: number, size: number, speed: FxRange, o: L = {}): L => ({ sprite: 'puff', count, life: [0.5, 1], shape: 'ball', r: size * 0.16, h: size * 0.14, speed, drag: 6, gravity: -1.8, size: [[0, size * 0.27], [0.18, size * 0.73], [1, size]], color: ['#3a2a22', '#2a2120', '#3f3836'], heat: [[0, 1.5], [0.3, 1], [0.62, 0.45], [0.88, 0]], ...FIRE, wear: [[0, 0], [0.55, 0.05], [1, 1]], alpha: 1, spin: 0.8, ...o })
const smoke = (count: number, size: number, speed: FxRange, o: L = {}): L => ({ sprite: 'puff', count, delay: [0.06, 0.2], life: [1.4, 2.4], shape: 'ball', r: size * 0.22, h: size * 0.16, speed, lift: [0.4, 1.8], drag: 2.6, gravity: -1.1, size: [[0, size * 0.3], [0.25, size * 0.62], [1, size]], color: SMOKE, alpha: [[0, 0], [0.12, 0.85], [0.5, 0.6], [1, 0]], wear: [[0, 0.02], [1, 0.75]], spin: 0.35, ...o })
const flames = (rate: number, size: number, r: number, o: L = {}): L[] => [
  { sprite: 'flame', rate, life: [0.5, 0.95], turn: 'up', tall: 1.55, shape: 'disc', r, go: 'up', spread: 0.35, speed: [size * 0.9, size * 1.9], size: [[0, size * 0.62], [0.25, size], [1, size * 0.34]], power: [[0, 1.25], [0.5, 1.05], [1, 0.5]], color: ['#ff8112', '#f4500a', '#a81604'], core: '#ff9a1f', wear: [[0, 0.12], [0.4, 0.05], [1, 0.95]], alpha: [[0, 0], [0.12, 0.95], [1, 0.9]], rough: 0.55, drift: 1.8, warp: 0.7, add: 0.12, stick: 0.8, rot: [-0.2, 0.2], ...o },
  { sprite: 'flame', rate: rate * 0.8, life: [0.32, 0.6], turn: 'up', tall: 1.5, shape: 'disc', r: r * 0.6, go: 'up', spread: 0.3, speed: [size * 0.7, size * 1.4], size: [[0, size * 0.45], [0.3, size * 0.62], [1, size * 0.16]], power: [[0, 2], [1, 1.3]], color: ['#ffc53d', '#ff9a1c'], core: '#fff0ae', wear: [[0, 0.1], [0.4, 0.04], [1, 0.9]], alpha: [[0, 0], [0.15, 0.95], [1, 0.9]], rough: 0.5, drift: 1.8, warp: 0.6, add: 0.45, stick: 0.8, near: 0.12, rot: [-0.16, 0.16], ...o },
]
const embers = (rate: number, r: number, o: L = {}): L => motes(['#ffa040', '#ff4a10', '#a81a04'], { rate, life: [0.7, 2.1], shape: 'disc', r, go: 'up', spread: 0.5, speed: [0.9, 2.6], drag: 0.6, gravity: -0.5, swirl: 8, wind: 1, size: [[0, 0.01], [0.15, 0.024], [1, 0.008]], ...EMBER, ...o })
/** Something slowly falling through the air around the place. */
const falling = (o: L): L => ({ shape: 'box', r: 7, h: 5, life: [4, 6], speed: 0.1, alpha: FADE, ...o })

/** Used by g.rush(). */
export const RUSH: FxRecipeOptions = { layers: [{ sprite: 'spark', size: 0.045, stretch: 0.05, power: 1.1, lit: 1, color: '#ffffff', alpha: [0, 0.5, 0.6, 0], vary: 0.4, soft: 0 }] }
/** Air that rushes past somebody who falls: short strokes that stand still while he goes by, from under his feet on. */
export const PAST: FxRecipeOptions = { loop: true, follow: true, where: 'feet', layers: [{ sprite: 'spark', rate: 80, shape: 'ring', r: 1, h: -1.2, speed: 0, life: [0.12, 0.2], size: 0.075, vary: 0.4, turn: 'up', tall: 16, power: 1, lit: 1, color: '#ffffff', alpha: [0, 0.65, 0], soft: 0 }] }
/** Where somebody will come down on water: rings that close around the place. */
export const POOL: FxRecipeOptions = { loop: true, layers: [{ sprite: 'ring', rate: 2.6, even: true, turn: 'flat', life: 0.6, size: [2.8, 0.8], power: 0.9, lit: 1, color: '#ffffff', alpha: [0, 0.5, 0.35], add: 0.2, vary: 0, stick: 1, soft: 0 }] }

/** What falls around everybody who looks, where the graphics card moves it: weather and motes of the sky (world/sky/weather.ts says how many). Their life is the time that each lies where it came down. */
export const AIRS: Record<string, FxRecipeOptions> = {
  _rain: { layers: [{ swarm: 'rain' }] },
  _snow: { layers: [{ swarm: 'snow', gravity: 3, wind: 1.3, swirl: 1.4, size: 0.042, vary: 0.55, life: [0.6, 3] }] },
  _snowflakes: { layers: [{ swarm: 'snow', gravity: 1.6, wind: 0.5, swirl: 1.2, size: 0.042, vary: 0.5, life: [1, 4] }] },
  _leaves: { layers: [{ swarm: 'leaf', life: [10, 26] }] },
  _petals: { layers: [{ swarm: 'petal', life: [10, 26] }] },
  /** Not weather: what somebody shakes out of a crown as he climbs in it. */ _shaken: { layers: [{ swarm: 'leaf', count: 70, life: [4, 8], shape: 'ball', r: 1, go: 'out', speed: [0.2, 1.6], land: 'lie' }] },
}

export const PRESETS = {
  // ---- blasts ----
  explosion: {
    about: 'A fiery blast about 3 m across, with smoke, debris and a scorch mark', sfx: 'explosion', color: '#ff8a2a', light: { color: '#ffb472', power: 5, range: 15, seconds: 0.45, h: 1 }, shake: 0.55, bend: 3.4,
    layers: [
      scorch(3.6), flash('#ff8a34', 6, 2.4, 0.2, { core: '#ffd9a0' }), flare('#ffa94a', 5, 4, 0.13, { core: '#fff6e0' }), blast(15, 2.2, [3, 8.5]), smoke(10, 3.1, [1.2, 3.4]),
      sparks(HOT, 300, [5, 19], { life: [0.35, 1.2], gravity: 16, drag: 1.3, size: [0.026, 0.012], bounce: 0.35 }), sweep('#a08c74', 12, 1.7, [6, 10], { r: 0.5, keep: true }),
      pieces('rock', '#4a4440', 9, 0.17, [5, 11], { trail: { sprite: 'puff', rate: 26, life: [0.4, 0.8], size: [0.14, 0.42], color: '#5a5350', alpha: [0.7, 0], keep: true } }), grit(['#4a4440', '#6b5f52', '#39322e'], 260, 0.05, [5, 14], { gravity: 18, life: [1.4, 3], keep: true }), motes(['#ff9a2a', '#ff3b0a'], { ...EMBER, count: 120, delay: [0.1, 0.4], shape: 'ball', r: 1, speed: [0.5, 2], gravity: -1.2, swirl: 9 }),
    ],
    toon: [
      scorch(3.2), { sprite: 'burst', life: 0.18, size: [2.6, 5.4], power: 1.25, color: '#ffd21c', core: '#ffffff', near: 0.6, add: 0, alpha: 1, wear: [[0, 0], [0.6, 0], [1, 1]] }, ring('#ffd24a', 6, 1.6, 0.35, { add: 0.2 }),
      { sprite: 'ball', count: 12, life: [0.5, 0.85], shape: 'ball', r: 0.4, h: 0.4, speed: [3.5, 8], drag: 6, gravity: -2, size: [[0, 0.6], [0.2, 1.9], [0.55, 1.7], [1, 0]], color: ['#ffb01c', '#ff8a1c', '#c8401c', '#574b48'], heat: [[0, 1.5], [0.45, 0.9], [0.68, 0.35], [0.8, 0]], core: '#ffd21c', deep: '#ff4a0a', alpha: 1, spin: 1 },
      { sprite: 'ball', count: 9, delay: [0.08, 0.2], life: [0.9, 1.5], shape: 'ball', r: 0.8, h: 0.6, speed: [1.5, 3.5], lift: [0.5, 2], drag: 3, gravity: -1.4, size: [[0, 0.5], [0.25, 1.7], [0.6, 1.4], [1, 0]], color: ['#6a5f5c', '#9a918c'], alpha: 1, keep: true },
      strokes(['#fff0a0', '#ff9f1c'], 14, [8, 15], { size: [0.16, 0.04], drag: 2 }), pieces('rock', '#5a5250', 8, 0.22, [5, 10]),
    ],
  },
  explosion_small: {
    about: 'A quick pop of fire: a grenade, a barrel, a downed drone', sfx: 'explosion_small', color: '#ff8a2a', light: { color: '#ffb472', power: 2.6, range: 8, seconds: 0.3, h: 0.5 }, shake: 0.25, bend: 1.5,
    layers: [flash('#ff8a34', 2.8, 2.4, 0.16, { core: '#ffd9a0' }), flare('#ffa94a', 2.2, 4, 0.11), blast(9, 1.05, [1.6, 4.4], { life: [0.35, 0.7] }), smoke(5, 1.5, [0.6, 1.7], { life: [0.9, 1.5] }), sparks(HOT, 160, [3, 13], { size: [0.02, 0.01] }), pieces('metal', '#5a5552', 4, 0.12, [3, 6]), grit(['#5a5552', '#3f3a37'], 90, 0.03, [2, 8], { keep: true })],
  },
  explosion_huge: {
    about: 'A huge blast in several bursts with a rising column: tanks, ships, bosses', sfx: 'explosion_big', color: '#ff8a2a', light: { color: '#ffb472', power: 9, range: 34, seconds: 0.9, h: 3 }, shake: 0.95, bend: 9,
    layers: [
      scorch(8.5, 20), flash('#ff8a34', 16, 2.4, 0.3, { core: '#ffe0b0' }), flare('#ffa94a', 12, 4, 0.18), blast(18, 4.6, [6, 15], { life: [0.8, 1.6] }), blast(6, 3, [2, 5], { delay: [0.12, 0.4], shape: 'shell', r: 2.6, life: [0.6, 1.1] }), blast(10, 3.4, [1, 3], { delay: [0.1, 0.35], go: 'up', spread: 0.5, speed: [6, 13], drag: 2.4, life: [1, 1.7] }),
      smoke(16, 6.5, [2, 6], { life: [2.4, 4.2], delay: [0.15, 0.5], lift: [1, 5] }), sweep('#a08c74', 22, 4, [13, 21], { r: 1.2, life: [0.9, 1.8], keep: true }), sparks(HOT, 700, [9, 34], { life: [0.6, 2], gravity: 16, drag: 1, size: [0.05, 0.02], bounce: 0.35 }),
      pieces('rock', '#4a4440', 16, 0.34, [9, 18], { life: [1.6, 3], trail: { sprite: 'puff', rate: 22, life: [0.6, 1.2], size: [0.3, 0.9], color: '#5a5350', alpha: [0.7, 0], keep: true } }), grit(['#4a4440', '#6b5f52', '#39322e'], 600, 0.06, [8, 24], { gravity: 18, life: [1.6, 3.2], keep: true }), motes(['#ff9a2a', '#ff3b0a'], { ...EMBER, count: 300, delay: [0.2, 1], shape: 'ball', r: 2.6, speed: [0.5, 3], gravity: -1.4, swirl: 9, life: [1.4, 3] }),
    ],
  },
  explosion_magic: {
    about: 'A burst of pure energy, no smoke. Any colour', sfx: 'magic_hit', color: '#a55cff', light: { power: 4.5, range: 13, seconds: 0.5, h: 1 }, shake: 0.4, bend: 4,
    layers: [
      { decal: 'wave', size: [0.6, 6], life: 0.5, power: [2, 0], alpha: [1, 0], color: '#a55cff' }, flash('#a55cff', 6.5, 2, 0.3, { core: '#f3e4ff' }), flare('#c79bff', 5.5, 3.5, 0.16), ring('#a55cff', 6, 2.2, 0.36), { sprite: 'rays', life: 0.4, size: [2.5, 6.5], power: [1.6, 0], color: '#c08aff', spin: 0.5 },
      { sprite: 'puff', count: 14, life: [0.4, 0.8], shape: 'ball', r: 0.3, speed: [4, 9], drag: 6, size: [[0, 0.5], [0.25, 1.5], [1, 2]], color: ['#b06aff', '#7430ff', '#2a0f8a'], power: [[0, 1.7], [0.4, 0.9], [1, 0.25]], alpha: [[0, 0.95], [0.4, 0.75], [1, 0]], wear: [0, 0.95], add: 0.2 },
      sparks(['#f0dcff', '#a55cff', '#5b2be0'], 300, [4, 18], { drag: 3, gravity: 3, life: [0.35, 0.95], power: TINTED }), glints('#e6ccff', 16, 1.8, 0.55, { delay: [0.05, 0.6] }), motes(['#d9b0ff', '#7a4bff'], { count: 260, shape: 'ball', r: 1, speed: [1, 4], life: [0.8, 1.7], gravity: -0.8 }),
    ],
  },
  shockwave: {
    about: 'A ring that sweeps dust off the ground. g.shockwave() adds the bent air', sfx: 'whoosh', color: '#d9cbb2', where: 'feet', shake: 0.3,
    layers: [{ decal: 'wave', size: [1, 10], life: 0.42, alpha: [0.8, 0], color: '#d8cdb8' }, sweep('#c2ad8e', 26, 1.8, [15, 20], { r: 0.8, life: [0.5, 1], drag: 4, keep: true }), pieces('rock', '#6b6258', 10, 0.1, [2, 5], { shape: 'ring', r: 1.5 }), grit(['#8a7c68', '#c2ad8e'], 320, 0.03, [6, 17], { shape: 'ring', r: 0.9, go: 'flat', spread: 0.35, drag: 1.6, life: [0.8, 1.8] })],
  },
  pulse: {
    about: 'A clean ring of energy along the ground and through the air', sfx: 'whoosh', color: '#2ea8ff', light: { power: 1.6, range: 9, seconds: 0.35 }, where: 'feet',
    layers: [{ decal: 'wave', size: [0.5, 10], life: 0.5, power: [2, 0.6], alpha: [1, 0], color: '#2ea8ff' }, { decal: 'ring', size: [0.3, 9.2], life: 0.6, delay: 0.05, power: [2.4, 0.8], alpha: [0.9, 0], color: '#5cc4ff' }, flash('#2ea8ff', 2.4, 1.6, 0.25), motes(['#bfeaff', '#3fa8ff'], { count: 280, shape: 'ring', r: 0.6, go: 'flat', spread: 0.2, speed: [7, 15], drag: 3.4, life: [0.35, 0.85] })],
  },
  slam: {
    about: 'Something heavy hits the ground: cracks, stones, dust', sfx: 'hit_heavy', color: '#c2ad8e', where: 'feet', wet: ['splash', 1.3], shake: 0.6, bend: 3, light: { color: '#ffd9a0', power: 1.5, range: 8, seconds: 0.2 },
    layers: [
      { decal: 'crack', size: [[0, 2.4], [0.02, 4], [1, 4]], life: 9, alpha: [[0, 1], [0.7, 0.9], [1, 0]], color: '#0c0a08', keep: true }, { decal: 'wave', size: [1, 7.5], life: 0.32, alpha: [0.95, 0], color: '#e4d8c0' }, sweep('#b8a282', 22, 1.7, [8, 14], { r: 0.7 }), cloud('#a8947a', 7, 1.6, [0.6, 1.8], { shape: 'disc', r: 0.8, lift: [0.5, 2] }),
      pieces('rock', '#7a6e60', 14, 0.17, [4, 9], { shape: 'disc', r: 1.1, spread: 0.9 }), grit(['#7a6e60', '#a8987c', '#5e5448'], 340, 0.045, [3, 11], { shape: 'disc', r: 1.1, spread: 1.3, life: [1.2, 3] }), sparks(['#fff0c8', '#ffc878'], 80, [5, 10], { go: 'up', spread: 2 }),
    ],
  },
  crack: {
    about: 'The ground splits and glows', sfx: 'break_stone', color: '#ff6a1a', where: 'feet', light: { power: 1.2, range: 6, seconds: 1.4, h: 0.3 }, shake: 0.35,
    layers: [{ decal: 'crack', size: [[0, 1.6], [0.04, 3.4], [1, 3.5]], life: 6, alpha: [[0, 1], [0.7, 0.9], [1, 0]], color: '#0a0705', keep: true }, { decal: 'crack', size: [[0, 1.6], [0.08, 3.4], [1, 3.5]], life: 2.6, power: [[0, 3.5], [0.5, 1.8], [1, 0]], alpha: [1, 0], color: '#ff6a1a' }, pieces('rock', '#6a5f55', 10, 0.14, [2, 6], { shape: 'disc', r: 1 }), grit(['#6a5f55', '#4a423b'], 160, 0.035, [2, 7], { shape: 'disc', r: 1 }), sweep('#a8947a', 10, 1.1, [2, 5]), embers(0, 0.9, { count: 170, delay: [0, 1.2] })],
  },
  emp: {
    about: 'A burst of electricity in all directions', sfx: 'lightning', color: '#6fb8ff', light: { power: 4, range: 13, seconds: 0.35, h: 0.8 }, shake: 0.3, bend: 4.5,
    layers: [
      { decal: 'wave', size: [0.5, 8.5], life: 0.42, power: [2, 0], alpha: [1, 0], color: '#6fb8ff' }, flash('#4a9cff', 5, 1.3, 0.24), flare('#9ccaff', 4, 4, 0.12), { sprite: 'orb', life: 0.36, size: [0.6, 6], power: [2, 0], alpha: [0.9, 0], color: '#6fb8ff', soft: 0 },
      { sprite: 'bolt', count: 12, delay: [0, 0.22], life: [0.07, 0.16], shape: 'ball', r: 1.1, size: [1.1, 1.7], tall: 1.6, power: 2.4, color: '#5aa4ff', core: '#f0f8ff', alpha: 1 }, sparks(['#ffffff', '#8ec8ff', '#3b7dff'], 280, [5, 17], { drag: 3.5, gravity: 4 }), { sprite: 'bolt', count: 8, delay: [0.2, 0.9], life: [0.05, 0.12], shape: 'disc', r: 2.4, h: 0.25, size: [0.4, 0.8], tall: 1.4, power: 2.6, color: '#7fc0ff', alpha: 1 },
    ],
  },
  // ---- fire and smoke ----
  fire: {
    about: 'A steady fire about 1.3 m high', sfx: 'fire', color: '#ff8a2a', loop: true, far: 1.4, light: { color: '#ffb066', power: 1.1, range: 9, h: 0.8 }, where: 'feet',
    layers: [
      { sprite: 'glow', rate: 7, life: 0.5, size: [2.1, 2.5], power: 0.3, color: '#ff5e14', alpha: [0, 1, 0], h: 0.55, core: '#ff6a1a', stick: 1 },
      ...flames(17, 0.95, 0.28),
      embers(80, 0.25, { h: 0.4 }),
      { sprite: 'wisp', rate: 5, life: [1.4, 2.4], h: 1.2, shape: 'disc', r: 0.15, go: 'up', spread: 0.25, speed: [0.9, 1.4], drag: 0.4, wind: 1, size: [0.5, 1.8], color: ['#3a3634', '#6a6664'], alpha: [[0, 0], [0.25, 0.32], [1, 0]], spin: 0.4, keep: true },
    ],
  },
  torch: {
    about: 'A small flame for torches, candles (scale 0.3) and lamps', color: '#ff8a2a', loop: true, far: 0.55, light: { color: '#ffb066', power: 0.7, range: 7, h: 0.25 }, where: 'head',
    layers: [{ sprite: 'glow', rate: 7, life: 0.5, size: [0.8, 1], power: 0.3, color: '#ff5e14', alpha: [0, 1, 0], h: 0.18, core: '#ff6a1a', stick: 1 }, ...flames(16, 0.36, 0.05), embers(16, 0.05, { h: 0.15, size: [0.014, 0.006], speed: [0.5, 1.6] })],
  },
  bonfire: {
    about: 'A roaring fire 3 m high', sfx: 'fire', color: '#ff8a2a', loop: true, far: 3.2, light: { color: '#ffb066', power: 2.6, range: 17, h: 1.6 }, where: 'feet',
    layers: [
      { sprite: 'glow', rate: 6, life: 0.6, size: [5, 5.8], power: 0.3, color: '#ff5e14', alpha: [0, 1, 0], h: 1.4, core: '#ff6a1a', stick: 1 },
      ...flames(24, 2, 0.75),
      embers(220, 0.7, { h: 0.8, speed: [1.6, 4.4], life: [1, 3], size: [[0, 0.014], [0.15, 0.032], [1, 0.01]] }),
      { sprite: 'puff', rate: 6, life: [2.4, 3.8], h: 2.6, shape: 'disc', r: 0.4, go: 'up', spread: 0.25, speed: [1.8, 2.6], drag: 0.4, wind: 1, size: [1, 3.6], color: ['#38332f', '#625c58'], alpha: [[0, 0], [0.25, 0.5], [1, 0]], wear: [0, 0.7], spin: 0.4, keep: true },
    ],
  },
  burn: {
    about: 'Flames all over a body: something on fire', sfx: 'fire', color: '#ff8a2a', loop: true, follow: true, light: { color: '#ffb066', power: 0.8, range: 6, h: 0 },
    layers: [
      ...flames(38, 0.6, 0).map((x) => ({ ...x, shape: 'body' as const, stick: 0.7, near: 0.2 })),
      embers(110, 0, { shape: 'body' }),
      { sprite: 'wisp', rate: 5, life: [0.9, 1.5], shape: 'body', go: 'up', speed: [0.8, 1.3], size: [0.3, 1], color: '#4a4543', alpha: [[0, 0], [0.25, 0.35], [1, 0]], keep: true },
    ],
  },
  flamethrower: {
    about: 'A roaring jet of fire. Give dir', sfx: 'fire', color: '#ff8a2a', loop: true, dir: [0, 0, 1], light: { color: '#ffb066', power: 2, range: 10, h: 0.2 },
    layers: [
      { sprite: 'puff', rate: 46, life: [0.5, 0.85], go: 'dir', spread: 0.24, speed: [8, 11], drag: 1.5, gravity: -2.2, size: [[0, 0.16], [0.4, 0.85], [1, 1.7]], color: ['#4a2a1a', '#2a2120', '#3f3836'], heat: [[0, 1.35], [0.35, 0.95], [0.7, 0.5], [1, 0]], core: '#ffa51f', deep: '#ee2c06', wear: [[0, 0], [0.6, 0.1], [1, 1]], alpha: 1, spin: 2 },
      { sprite: 'glow', rate: 14, life: 0.16, size: [0.5, 0.9], power: 1.4, color: '#ff7a1c', core: '#fff0c0', stick: 1 },
      sparks(HOT, 0, [7, 15], { rate: 240, go: 'dir', spread: 0.4, gravity: 4, count: undefined }),
    ],
  },
  fireball: {
    about: 'A burning projectile. Follows its entity', color: '#ff8a2a', loop: true, follow: true, light: { color: '#ffb066', power: 1.6, range: 8, h: 0 },
    layers: [
      { tail: 'glow', size: 0.62, life: 0.28, power: 1.7, color: '#ff5a0a' },
      { sprite: 'glow', rate: 18, life: 0.14, size: 1.7, power: 0.9, color: '#ff5a0a', stick: 1, alpha: [0.7, 0.7] },
      { sprite: 'puff', rate: 26, life: [0.12, 0.2], size: [0.52, 0.56], color: '#4a2a1a', heat: 1.3, core: '#ffd05a', deep: '#ff5a0a', alpha: [0, 1, 0], spin: 4, stick: 1, vary: 0.1, near: 0.1 },
      { sprite: 'puff', rate: 70, life: [0.18, 0.42], shape: 'ball', r: 0.08, speed: [0.1, 0.8], size: [[0, 0.4], [0.3, 0.46], [1, 0.16]], color: ['#4a2a1a', '#2a2120'], heat: [[0, 1.3], [0.4, 0.85], [1, 0.1]], core: '#ffa51f', deep: '#ee2c06', wear: [[0, 0], [1, 0.95]], alpha: 1, spin: 3, stick: 0.12 },
      sparks(HOT, 0, [0.4, 2.4], { rate: 220, count: undefined, gravity: 4 }),
    ],
  },
  flare: {
    about: 'The burning end of a signal flare: a white core that hisses sparks', color: '#ff5a36', loop: true, far: 0.5, light: { color: '#ff5a36', power: 2, range: 12, h: 0.4 },
    layers: [
      { sprite: 'glow', rate: 12, life: 0.24, size: [0.5, 0.75], power: 0.55, color: '#ff3a18', alpha: [0, 1, 0], core: '#ff6a40', stick: 1 }, { sprite: 'glow', rate: 24, life: 0.09, size: [0.1, 0.16], power: 5, color: '#ff9a6a', alpha: [0, 1, 0], core: '#ffffff', stick: 1 },
      { swarm: 'spark', rate: 70, life: [0.12, 0.5], shape: 'ball', r: 0.01, go: 'up', spread: 2.2, speed: [0.5, 2.6], drag: 1.4, gravity: 7, bounce: 0.3, size: [0.009, 0.004], stretch: 0.02, power: [[0, 6], [0.5, 4], [1, 0.4]], color: ['#ffe0c0', '#ff9040', '#ff4010'] },
      { sprite: 'puff', rate: 5, go: 'up', spread: 0.35, speed: [0.3, 0.8], drag: 0.8, life: [1.2, 2.4], size: [0.1, 0.7], color: '#a99a94', alpha: [[0, 0], [0.15, 0.2], [0.5, 0.1], [1, 0]], wear: [0.1, 0.8], spin: 0.4, wind: 1 },
    ],
  },
  embers: { about: 'Glowing specks drifting up over a wide area', color: '#ff8a2a', loop: true, warm: true, where: 'feet', layers: [embers(110, 0, { shape: 'box', r: 6, h: 3, life: [2, 4], speed: [0.3, 1], size: [[0, 0.012], [0.2, 0.03], [1, 0.01]] })] },
  smoke: {
    about: 'A rising column of smoke', color: '#8a8683', loop: true, where: 'feet',
    layers: [
      { sprite: 'puff', rate: 9, life: [2, 3.2], shape: 'disc', r: 0.15, go: 'up', spread: 0.3, speed: [1.3, 1.9], drag: 0.5, wind: 1, swirl: 1.2, size: [0.45, 2.1], color: ['#6f6b68', '#8f8b88'], alpha: [[0, 0], [0.12, 0.85], [0.5, 0.55], [1, 0]], wear: [[0, 0], [0.4, 0.1], [1, 0.8]], spin: 0.4 },
    ],
  },
  smoulder: { about: 'A thin wisp of smoke from something that has just burnt', color: '#cfc9c4', layers: [{ sprite: 'puff', count: 1, shape: 'ball', r: 0.03, go: 'up', spread: 0.4, speed: [0.35, 0.7], drag: 0.8, gravity: -0.5, wind: 0.7, swirl: 0.6, life: [0.7, 1.3], size: [0.07, 0.46], color: ['#e4dfda', '#b4aea8'], alpha: [[0, 0], [0.15, 0.62], [1, 0]], wear: [0.05, 0.8], spin: 0.9 }] },
  singe: {
    about: 'A sole touches something hot: a hiss of smoke and two sparks', color: '#d9d4cf', where: 'feet',
    layers: [
      { sprite: 'puff', count: 4, shape: 'disc', r: 0.06, go: 'up', spread: 0.9, speed: [0.5, 1.2], drag: 1.6, gravity: -0.8, life: [0.35, 0.75], size: [0.06, 0.34], color: ['#e8e4e0', '#b9b3ad'], alpha: [[0, 0.6], [0.4, 0.35], [1, 0]], wear: [0.05, 0.75], spin: 0.8, away: 1.5 },
      { sprite: 'dot', count: 4, shape: 'disc', r: 0.08, go: 'up', spread: 1.3, speed: [0.8, 2.2], gravity: 5, life: [0.25, 0.5], size: 0.022, power: 3, color: '#ff8a2a' },
    ],
  },
  puff: { about: 'A soft white cloud that pops and is gone', sfx: 'pop', color: '#f2eee8', layers: [cloud(['#ffffff', '#ece8e2'], 14, 1.25, [1.2, 3.4], { shape: 'ball', r: 0.35, life: [0.4, 0.8], alpha: [[0, 1], [0.4, 0.9], [1, 0]], power: 0.12, lit: 1, add: 0 })] },
  steam: {
    about: 'A jet of white steam. Give dir', color: '#f0f4f6', loop: true,
    layers: [{ sprite: 'wisp', rate: 26, life: [0.6, 1.2], go: 'dir', spread: 0.22, speed: [2.6, 4], drag: 1.8, gravity: -1.4, wind: 0.6, size: [0.16, 1.25], color: '#f4f7f8', alpha: [[0, 0.7], [0.3, 0.5], [1, 0]], spin: 0.8 }],
  },
  exhaust: {
    about: 'Small grey puffs from an engine. Give dir', color: '#8c8a88', loop: true, follow: true, dir: [0, 0, -1],
    layers: [{ sprite: 'puff', rate: 16, life: [0.35, 0.7], go: 'dir', spread: 0.4, speed: [0.8, 1.6], drag: 2, gravity: -1, size: [0.14, 0.75], color: '#8c8a88', alpha: [[0, 0.7], [1, 0]], wear: [0, 0.7], spin: 1 }],
  },
  boost: {
    about: 'A turbo flame from a car, a sled, a jet pack. Give dir', sfx: 'boost', color: '#3fa0ff', loop: true, dir: [0, 0, -1], light: { power: 1.2, range: 6, h: 0 },
    layers: [
      { sprite: 'flame', rate: 42, life: [0.08, 0.15], go: 'dir', spread: 0.16, speed: [2.5, 3.6], turn: 'along', stretch: 0, tall: 1.9, size: [1.05, 0.55], power: [1.7, 1], color: ['#2f8cff', '#1c3cff'], core: '#9cdcff', stick: 1, warp: 0.6, drift: 2, alpha: 1, add: 0.2 },
      { sprite: 'flame', rate: 36, life: [0.06, 0.1], go: 'dir', spread: 0.08, speed: [2.5, 3.6], turn: 'along', stretch: 0, tall: 2, size: [0.6, 0.35], power: 2.6, color: '#8fd4ff', core: '#ffffff', stick: 1, alpha: 1, near: 0.05 },
      { sprite: 'glow', rate: 16, life: 0.12, size: 0.95, power: 1.1, color: '#3fa0ff', core: '#ffffff', stick: 1, alpha: 0.8 },
      sparks(['#d6eeff', '#3f8cff'], 0, [2, 8], { rate: 280, count: undefined, go: 'dir', spread: 0.6, gravity: 5, life: [0.12, 0.5] }),
    ],
  },
  jet: {
    about: 'Flame and a thick trail of smoke: rockets and missiles', sfx: 'rocket', color: '#ff8a2a', loop: true, dir: [0, 0, -1], light: { color: '#ffb472', power: 1.4, range: 7, h: 0 },
    layers: [
      { sprite: 'flame', rate: 42, life: [0.07, 0.13], go: 'dir', spread: 0.14, speed: [3, 5], turn: 'along', stretch: 0, tall: 1.9, size: [0.95, 0.5], power: [1.5, 0.9], color: ['#ff9a1c', '#ff4a0a'], core: '#ffd25a', stick: 1, alpha: 1, add: 0.2, near: 0.05 },
      { sprite: 'flame', rate: 34, life: [0.05, 0.09], go: 'dir', spread: 0.08, speed: [3, 5], turn: 'along', stretch: 0, tall: 2, size: [0.55, 0.32], power: 2.4, color: '#ffd98a', core: '#ffffff', stick: 1, alpha: 1, near: 0.1 },
      { sprite: 'puff', rate: 54, delay: 0.06, life: [0.8, 1.6], go: 'dir', spread: 0.3, speed: [1, 2.4], drag: 2, size: [[0, 0.3], [0.3, 0.8], [1, 1.35]], color: ['#b8aca4', '#dcd8d4'], heat: [[0, 0.75], [0.1, 0]], ...FIRE, alpha: [[0, 0.8], [0.4, 0.55], [1, 0]], wear: [0, 0.75], spin: 0.8, keep: true },
    ],
  },
  // ---- ground ----
  dust: { about: 'A small burst of dust', color: '#c2ad8e', where: 'feet', wet: ['paddle', 1.6], layers: [sweep('#c2ad8e', 9, 0.95, [1.2, 3], { r: 0.2, spread: 0.5 }), grit('#a89474', 40, 0.018, [1, 3.4], { shape: 'disc', r: 0.25, life: [0.6, 1.3] })] },
  land: { about: 'Someone lands from a jump', sfx: 'land', color: '#c2ad8e', where: 'feet', wet: ['splash', 0.5], layers: [sweep('#c2ad8e', 14, 0.75, [2.6, 4.4], { r: 0.28, life: [0.35, 0.65] }), grit(['#8a7c68', '#c2ad8e'], 70, 0.022, [1, 3.6], { shape: 'ring', r: 0.28, life: [0.5, 1.2] })] },
  push: {
    about: 'Dust from feet that push off hard. dir: where it is thrown', color: '#c2ad8e', where: 'feet', wet: ['spray', 0.35],
    layers: [{ sprite: 'puff', count: 9, shape: 'disc', r: 0.16, go: 'dir', spread: 0.8, speed: [1.1, 3.6], drag: 4, gravity: -0.3, life: [0.35, 0.7], size: [0.14, 0.62], color: '#c2ad8e', alpha: [[0, 0.7], [0.4, 0.45], [1, 0]], wear: [0.05, 0.7], spin: 0.8 }, grit('#a89474', 50, 0.016, [1.2, 4.6], { go: 'dir', spread: 0.7, life: [0.5, 1.1] })],
  },
  spin: {
    about: 'A ring of air around somebody who whirls', color: '#ffffff', where: 'middle', follow: true,
    layers: [{ sprite: 'swirl', turn: 'flat', life: 0.42, size: [0.9, 2.5], power: 0.75, lit: 1, color: '#ffffff', alpha: [0.5, 0], spin: 15, stick: 1, vary: 0 }, ring('#ffffff', 2.3, 0.9, 0.34, { turn: 'flat', lit: 1, alpha: [0.45, 0], stick: 1 }), { sprite: 'puff', count: 7, h: -0.8, shape: 'ring', r: 0.35, go: 'flat', spread: 0.3, speed: [1.6, 3], drag: 4, life: [0.3, 0.6], size: [0.12, 0.5], color: '#d8ccb6', alpha: [0.4, 0], wear: [0.1, 0.8] }],
  },
  step: { about: 'A footstep', color: '#c2ad8e', where: 'feet', wet: ['paddle', 1], layers: [{ sprite: 'puff', count: 3, shape: 'disc', r: 0.08, go: 'up', spread: 1.6, speed: [0.3, 0.8], drag: 3, life: [0.3, 0.55], size: [0.1, 0.36], color: '#c2ad8e', alpha: [0.5, 0], wear: [0.05, 0.7], spin: 0.8 }] },
  skid: {
    about: 'Tyre smoke while drifting. Follows its entity', color: '#e4e0dc', loop: true, follow: true, where: 'feet',
    layers: [
      { sprite: 'puff', rate: 26, shape: 'disc', r: 0.2, h: 0.1, go: 'up', spread: 1.5, speed: [0.4, 1.3], drag: 1.6, gravity: -0.6, life: [0.6, 1.15], size: [0.3, 1.5], color: ['#efece8', '#d6d2ce'], alpha: [[0, 0.65], [0.3, 0.45], [1, 0]], wear: [0.02, 0.65], spin: 1.2, stick: 0.25 },
    ],
  },
  dash: {
    about: 'A burst of speed: streaks and dust behind. dir is the way it dashes', sfx: 'dash', color: '#ffffff', where: 'middle', dir: [0, 0, 1],
    layers: [
      { sprite: 'spark', count: 16, shape: 'ball', r: 0.7, go: 'dir', speed: [6, 13], drag: 4, life: [0.2, 0.38], size: [0.08, 0.03], stretch: 0.2, power: 1.3, lit: 1, color: '#ffffff', alpha: [0.95, 0] },
      ring('#ffffff', 2.4, 1.3, 0.26, { turn: 'flat', lit: 1, alpha: [0.85, 0] }),
      cloud('#e0d4c2', 11, 1, [0.8, 2.4], { h: -0.75, shape: 'disc', r: 0.4, life: [0.35, 0.75] }),
    ],
  },
  debris: {
    about: 'Something breaks into pieces. Give its colour', sfx: 'break_stone', color: '#a89880', shake: 0.2,
    layers: [
      { mesh: 'rock', count: 20, size: 0.2, vary: 0.65, color: '#a89880', shape: 'ball', r: 0.45, life: [1.1, 2.2], speed: [2, 6], lift: [1, 4] },
      { mesh: 'splinter', count: 8, size: 0.24, color: '#a89880', shape: 'ball', r: 0.4, life: [1, 1.8], speed: [2, 6], lift: [1, 4] }, grit('#a89880', 220, 0.04, [1.5, 7], { shape: 'ball', r: 0.45, go: 'out', lift: [0.5, 4], life: [1.2, 3] }),
      cloud('#c9bba6', 10, 1.5, [1, 3], { shape: 'ball', r: 0.4 }),
    ],
  },
  dig: {
    about: 'Earth thrown up by a shovel, a wheel or a mole', sfx: 'crunch', color: '#6b4a30', where: 'feet',
    layers: [
      { mesh: 'rock', count: 12, size: 0.085, vary: 0.6, color: '#6b4a30', shape: 'disc', r: 0.2, go: 'dir', spread: 0.9, speed: [2.4, 5], life: [0.6, 1.1] }, grit(['#6b4a30', '#8a6a4a', '#4a3220'], 180, 0.028, [1.8, 5.6], { shape: 'disc', r: 0.2, go: 'dir', spread: 1.1, life: [0.8, 2] }),
      cloud('#8a6a4a', 6, 0.7, [0.5, 1.4], { shape: 'disc', r: 0.2, go: 'up', spread: 1.2, life: [0.4, 0.8] }),
    ],
  },
  // ---- gardens ----
  till: {
    about: 'A spade turns a square of earth over', sfx: 'till', color: '#6b4a30', where: 'feet',
    layers: [
      { mesh: 'rock', count: 7, size: 0.05, vary: 0.7, color: '#6b4a30', shape: 'disc', r: 0.28, go: 'up', spread: 0.8, speed: [1.2, 2.6], life: [0.5, 0.9] }, grit(['#6b4a30', '#8a6a4a', '#4a3220'], 130, 0.024, [0.9, 2.9], { shape: 'disc', r: 0.3, go: 'up', spread: 0.9, life: [0.6, 1.6] }),
      cloud('#9a7a58', 4, 0.5, [0.3, 0.8], { shape: 'disc', r: 0.25, go: 'up', spread: 1.2, life: [0.4, 0.8] }),
    ],
  },
  sow: {
    about: 'Seeds that fall into a furrow', sfx: 'sow', color: '#d8b878', where: 'feet',
    layers: [{ sprite: 'dot', count: 16, h: 0.42, shape: 'disc', r: 0.24, go: 'up', spread: 0.9, speed: [0.3, 1.1], gravity: 9, life: [0.3, 0.42], size: 0.034, vary: 0.4, color: '#d8b878', lit: 1, alpha: [[0, 1], [0.9, 1], [1, 0]] }, cloud('#a08060', 3, 0.34, [0.1, 0.4], { delay: 0.3, shape: 'disc', r: 0.24, go: 'up', spread: 1.2, life: [0.35, 0.6] })],
  },
  shower: {
    about: 'Water out of a can. dir: the way it falls', sfx: 'pour', color: '#cfeaff', loop: true,
    layers: [
      { sprite: 'drop', rate: 150, turn: 'along', stretch: 0.035, shape: 'ball', r: 0.035, go: 'dir', spread: 0.42, speed: [1.5, 2.4], gravity: 9, life: [0.26, 0.4], size: 0.034, color: '#e4f4ff', alpha: 0.85, end: { sprite: 'ring', turn: 'flat', life: 0.3, size: [0.03, 0.2], power: 0.6, lit: 1, color: '#ffffff', alpha: [0.45, 0], add: 0.2, count: 1 } },
      { sprite: 'puff', rate: 14, shape: 'ball', r: 0.05, go: 'dir', spread: 0.5, speed: [0.8, 1.4], drag: 2, life: [0.25, 0.45], size: [0.08, 0.36], color: '#eef8ff', alpha: [0.2, 0] },
    ],
  },
  pluck: {
    about: 'Something ripe comes out of the ground', sfx: 'pluck', color: '#8fc84a', where: 'feet',
    layers: [
      { mesh: 'leaf', count: 9, size: 0.09, vary: 0.5, color: '#8fc84a', h: 0.15, shape: 'disc', r: 0.22, go: 'up', spread: 1, speed: [1.2, 2.8], life: [0.6, 1.1] }, grit(['#6b4a30', '#8a6a4a'], 60, 0.02, [0.8, 2.4], { shape: 'disc', r: 0.24, go: 'up', spread: 1, life: [0.5, 1.2], keep: true }),
      ring('#fff2b0', 1.1, 1.2, 0.26, { turn: 'flat', lit: 1, alpha: [0.6, 0], keep: true }), glints('#ffe890', 6, 0.42, 0.34, { shape: 'disc', keep: true, power: 3 }),
    ],
  },
  // ---- hits ----
  hit: {
    about: 'A blow lands. Works for almost anything', sfx: 'hit', color: '#ffc85a', light: { power: 1.4, range: 6, seconds: 0.14, h: 0 }, shake: 0.12,
    layers: [
      flash('#ff9a2a', 2.1, 1.5, 0.15),
      flare('#ffc35a', 2.4, 4, 0.13),
      ring('#ffb84a', 2, 2.2, 0.22),
      sparks(['#ffe6a8', '#ffa83a', '#ff6a14'], 130, [3, 13], { drag: 3.4 }),
      cloud('#e8ded0', 6, 0.9, [1.4, 3.2], { life: [0.25, 0.5], keep: true }),
    ],
    toon: [
      { sprite: 'burst', life: 0.17, size: [0.9, 2.1], power: 1.25, color: '#ffc81c', core: '#ffffff', near: 0.5, add: 0, alpha: 1, wear: [[0, 0], [0.55, 0], [1, 1]] },
      ring('#ffffff', 1.9, 1.3, 0.2, { add: 0 }),
      strokes(['#fff6c0', '#ffb01c'], 8, [5, 9], { size: [0.14, 0.03], drag: 5 }),
      { sprite: 'star', count: 4, life: [0.35, 0.5], speed: [2.5, 4.5], drag: 3, gravity: 6, size: [[0, 0.1], [0.3, 0.28], [1, 0]], power: 1, color: '#ffd21c', alpha: 1, spin: 5 },
    ],
  },
  hit_slash: {
    about: 'A blade cuts through. dir is the way it cuts', sfx: 'hit', color: '#ffe2b0', light: { power: 1.4, range: 5, seconds: 0.12, h: 0 }, shake: 0.12,
    layers: [
      { sprite: 'cut', life: 0.2, size: [[0, 0.16], [0.2, 0.34], [1, 0.03]], tall: 8, power: [[0, 5], [1, 2]], color: '#ffe2b0', core: '#ffffff', alpha: 1, near: 0.5, vary: 0.1 },
      flare('#ffe2b0', 1.2, 3.5, 0.1),
      sparks(['#fff2d0', '#ffb84a'], 150, [4, 15], { drag: 3.4, go: 'dir', spread: 1.1 }),
      sparks(['#fff2d0', '#ffb84a'], 50, [2, 8], { drag: 3.4 }),
    ],
  },
  hit_blunt: {
    about: 'A blunt, heavy blow', sfx: 'hit_heavy', color: '#fff0cc', light: { power: 1, range: 5, seconds: 0.12, h: 0 }, shake: 0.25, bend: 1.2,
    layers: [
      { sprite: 'burst', life: 0.15, size: [0.8, 1.9], power: 1.3, color: '#fff0cc', core: '#ffffff', near: 0.5, alpha: 1, wear: [[0, 0], [0.45, 0], [1, 1]] },
      ring('#ffffff', 2.1, 1.4, 0.22),
      cloud('#e2d6c4', 9, 0.95, [2, 4.4], { life: [0.3, 0.6], keep: true }),
      sparks(['#fff6e0', '#ffd08a'], 60, [3, 10], { drag: 3.4 }),
    ],
  },
  blow: {
    about: 'A shove or a bump: seen round the bodies, never over them. dir is the way they fly. g.blow() uses it', sfx: 'hit', color: '#fff0cc', dir: [0, 0, 1],
    layers: [
      { sprite: 'burst', life: 0.16, size: [0.7, 1.7], power: 1.5, color: '#fff0cc', core: '#ffffff', near: -0.9, alpha: 1, wear: [[0, 0], [0.45, 0], [1, 1]] },
      sparks(['#fff6e0', '#ffd08a'], 70, [4, 11], { drag: 3.4, shape: 'ring', r: 0.35 }), cloud('#e2d6c4', 6, 0.55, [2.6, 5], { life: [0.25, 0.5], near: -0.6 }),
    ],
  },
  blow_big: {
    about: 'A blow that sends somebody flying: a star behind them, a ring along the ground, streaks and crumbs the way they go', sfx: 'hit_heavy', color: '#ffc02c', dir: [0, 0, 1], light: { power: 1.6, range: 7, seconds: 0.16, h: 0.4 }, bend: 1.6,
    layers: [
      { sprite: 'burst', life: 0.26, size: [1.6, 4.2], power: 2, color: '#ffc02c', core: '#ffffff', near: -1.6, alpha: 1, wear: [[0, 0], [0.5, 0], [1, 1]] },
      { sprite: 'cut', count: 3, life: 0.24, size: [[0, 0.16], [0.2, 0.36], [1, 0.03]], tall: 9, power: [5, 2], color: '#ffd98a', core: '#ffffff', alpha: 1, near: -1.2 },
      { decal: 'wave', size: [0.8, 6], life: 0.34, alpha: [0.9, 0], color: '#fff3d8' }, sparks(['#fff2c0', '#ffa81c', '#ff5a10'], 220, [6, 19], { drag: 3, life: [0.3, 0.8], shape: 'ring', r: 0.5 }),
      cloud('#e8dcc8', 12, 0.9, [4, 8], { life: [0.35, 0.8], keep: true, near: -0.8 }), pieces('rock', ['#8a7c68', '#b8a88c'], 12, 0.09, [4, 8], { spread: 1.2 }),
    ],
  },
  hit_crit: {
    about: 'A decisive blow', sfx: 'hit_heavy', color: '#ffb01c', light: { power: 3, range: 9, seconds: 0.2, h: 0 }, shake: 0.35, bend: 2,
    layers: [
      flash('#ff9a1c', 3, 2, 0.18),
      { sprite: 'burst', life: 0.2, size: [1.2, 2.9], power: 1.7, color: '#ffb01c', core: '#ffffff', near: 0.6, alpha: 1, wear: [[0, 0], [0.45, 0], [1, 1]] },
      { sprite: 'cut', count: 2, life: 0.24, size: [[0, 0.2], [0.2, 0.42], [1, 0.03]], tall: 8.5, power: [5, 2], color: '#ffd98a', core: '#ffffff', alpha: 1, near: 0.7 },
      ring('#ffe2a0', 3.4, 2.4, 0.3),
      sparks(['#fff2c0', '#ffa81c', '#ff5a10'], 230, [4, 19], { drag: 3, life: [0.3, 0.9] }),
      glints('#fff0b0', 8, 1, 0.5, { delay: [0.05, 0.4] }),
    ],
  },
  hit_magic: {
    about: 'A spell lands. Any colour', sfx: 'magic_hit', color: '#a55cff', light: { power: 2, range: 7, seconds: 0.25, h: 0 }, shake: 0.12,
    layers: [
      flash('#a55cff', 2.4, 1.8, 0.2, { core: '#f0dcff' }),
      flare('#d0a8ff', 1.8, 3.5, 0.13),
      ring('#c79bff', 2.2, 2.2, 0.28),
      { sprite: 'wisp', count: 6, life: [0.35, 0.7], speed: [1, 2.6], drag: 4, size: [0.4, 1.3], power: [1.2, 0], color: '#8a4bff', alpha: [0.7, 0], add: 0.7 },
      sparks(['#f0dcff', '#a55cff'], 150, [2, 11], { drag: 3.6, gravity: 2, power: TINTED }),
      glints('#e6ccff', 6, 0.7, 0.35),
    ],
  },
  block: {
    about: 'A weapon is stopped by a shield. dir points at the attacker', sfx: 'block', color: '#a8d8ff', light: { power: 1.6, range: 6, seconds: 0.14, h: 0 }, shake: 0.15,
    layers: [
      flare('#cfe9ff', 2, 4, 0.12),
      { sprite: 'ring', life: 0.24, turn: 'flat', size: [0.4, 1.9], power: [2.4, 0.4], color: '#a8d8ff', wear: [0, 0.8] },
      { sprite: 'hex', count: 5, life: [0.2, 0.36], shape: 'disc', r: 0.5, turn: 'flat', size: [0.3, 0.42], rot: 0, power: [1.8, 0], color: '#8fccff', alpha: [0.9, 0] },
      sparks(['#ffffff', '#ffd98a', '#ff9a3a'], 170, [3, 12], { go: 'dir', spread: 2 }),
    ],
  },
  sparks: {
    about: 'Metal on metal. dir is the way they fly', sfx: 'hit_metal', color: '#ffb84a', light: { power: 1, range: 5, seconds: 0.16, h: 0 },
    layers: [flare('#ffe0a0', 0.9, 4, 0.08), sparks(['#fff0c8', '#ffb030', '#ff6010', '#a82a06'], 220, [2, 10], { go: 'dir', spread: 1.4, life: [0.3, 1.1], drag: 0.8, size: [0.015, 0.008] })],
  },
  hit_wall: {
    about: 'A bullet strikes a wall or the ground. Give dir: the way the surface faces', sfx: 'impact_stone', color: '#b8aa98',
    layers: [
      flash('#ffcf8a', 0.8, 2, 0.08, { keep: true }),
      flare('#ffe0a8', 0.75, 4, 0.08, { keep: true }),
      { sprite: 'puff', count: 6, go: 'dir', spread: 0.5, speed: [2.5, 6.5], drag: 6, life: [0.45, 0.95], size: [0.16, 0.85], color: '#b8aa98', alpha: [[0, 0.9], [0.5, 0.6], [1, 0]], wear: [0.02, 0.7], spin: 1 },
      { sprite: 'puff', count: 5, go: 'flat', speed: [1, 2.2], drag: 5, life: [0.35, 0.7], size: [0.14, 0.6], color: '#b8aa98', alpha: [0.75, 0], wear: [0.02, 0.7] },
      sparks(['#fff0c8', '#ffb030'], 45, [3, 10], { go: 'dir', spread: 1.6, keep: true }),
      { mesh: 'rock', count: 5, size: 0.06, vary: 0.5, color: '#9a8c7a', go: 'dir', spread: 1.2, speed: [2, 5.5], life: [0.6, 1.2] }, grit('#9a8c7a', 90, 0.02, [1.4, 6.5], { go: 'dir', spread: 1.4, life: [0.8, 2] }),
      { sprite: 'puff', count: 3, go: 'dir', spread: 0.5, speed: [0.2, 0.7], drag: 2, life: [1.2, 2.2], size: [0.25, 1], color: '#b8aa98', alpha: [[0, 0.3], [0.4, 0.16], [1, 0]], wear: [0.1, 0.8] },
    ],
  },
  blood: {
    about: 'Dark drops that stain the ground for a minute. Friendly looks show stars instead', sfx: 'splat', color: '#4a0609',
    layers: [mistOf('#40090b', 0.6), dropsOf('#2c0508', '#2c0406', 24, 0.012), dropsOf('#2c0508', '#2c0406', 5, 0.013)],
  },
  wound_dark: {
    about: 'What comes out of realistic creatures: old, nearly black blood and a little dust', sfx: 'splat', color: '#1c0705',
    layers: [mistOf('#2c1310', 0.6), dropsOf('#200806', '#120302', 22, 0.012), dropsOf('#200806', '#120302', 5, 0.013), dustOf('#4a423b', 0.16)],
  },
  wound_ice: {
    about: 'A frozen body is hit: splinters and powder of ice that stay on the floor', sfx: 'ice', color: '#7f8b90',
    layers: [mistOf('#7f8b90', 0.3), chipsOf('splinter', 12, 0.05, ['#8d9ca2', '#5e7079']), chipsOf('rock', 16, 0.022, ['#8697a0', '#4d5c64']), grainsOf('#a9b7bd', 220), dustOf('#79858a', 0.2)],
  },
  wound_ash: {
    about: 'A burnt body is hit: flakes of char, ash that sinks, a few embers', sfx: 'break_wood', color: '#2a2421',
    layers: [mistOf('#1f1a18', 0.5), chipsOf('splinter', 12, 0.036, ['#1c1715', '#2c2622']), chipsOf('rock', 12, 0.022, ['#17130f', '#2e2622']), grainsOf('#ff7a30', 40, 2.4), dustOf('#3a332f', 0.3)],
  },
  wound_dust: {
    about: 'A doll or a statue is hit: chips and dust of plaster', sfx: 'impact_stone', color: '#7d7468',
    layers: [mistOf('#7d7468', 0.3), chipsOf('rock', 16, 0.026, ['#8f8575', '#5f574b']), grainsOf('#9a9080', 180), dustOf('#6f675b', 0.24)],
  },
  thud: {
    about: 'A heavy body meets the floor: dust pressed out low at its sides', where: 'feet', color: '#6b6359',
    layers: [{ sprite: 'wisp', count: 16, go: 'flat', speed: [0.8, 2.3], drag: 3.2, life: [0.9, 1.9], size: [0.2, 0.95], color: '#5a534a', alpha: [[0, 0], [0.12, 0.2], [0.5, 0.1], [1, 0]], r: 0.35 }],
  },
  pool: {
    about: 'A dark pool that spreads slowly under who lies there, and stays for a minute', where: 'feet', color: '#2c0406',
    layers: [{ decal: 'pool', size: [[0, 0.15], [0.06, 0.6], [0.2, 1.05], [0.45, 1.25], [1, 1.3]], life: [50, 56], color: '#2c0406', alpha: [[0, 0], [0.01, 0.95], [0.92, 0.9], [1, 0]] }],
  },
  goo: {
    about: 'Slime, paint or juice splatters. Give a colour', sfx: 'splat', color: '#7bd621',
    layers: [
      { sprite: 'splash', count: 5, life: [0.2, 0.34], speed: [0.5, 1.5], size: [0.5, 1.5], color: '#7bd621', alpha: 1, wear: [[0, 0], [0.4, 0.1], [1, 1]] },
      { sprite: 'drop', count: 26, turn: 'along', stretch: 0.015, tall: 1.35, go: 'dir', spread: 2, speed: [2.4, 6.5], lift: [0.5, 2.5], gravity: 16, drag: 0.5, life: [0.8, 1.5], size: 0.1, vary: 0.7, color: '#7bd621', alpha: 1, land: { decal: 'splat', size: 0.6, vary: 0.6, life: [7, 11], color: '#7bd621', alpha: [[0, 1], [0.7, 0.9], [1, 0]] } },
      { decal: 'splat', size: [1.2, 1.9], life: 10, color: '#7bd621', alpha: [[0, 1], [0.7, 0.9], [1, 0]] },
    ],
  },
  hit_spark: {
    about: 'A small hit: a bullet, an arrow, a bite. dir is the way the surface faces', sfx: 'hit', color: '#ffc85a', light: { power: 0.8, range: 4, seconds: 0.1, h: 0 },
    layers: [
      flash('#ff9a2a', 1.3, 1.6, 0.13),
      flare('#ffd890', 1.45, 4, 0.12),
      ring('#ffc85a', 0.9, 1.8, 0.16),
      sparks(['#fff0c0', '#ffa83a', '#ff6a14'], 90, [2.4, 10], { go: 'dir', spread: 2, drag: 3, life: [0.18, 0.6] }),
      cloud('#d8cbb8', 5, 0.62, [0.7, 2], { life: [0.3, 0.65], keep: true }),
    ],
  },
  parry: {
    about: 'A blow turned aside at the last moment', sfx: 'parry', color: '#ffe08a', light: { power: 3, range: 9, seconds: 0.22, h: 0 }, shake: 0.2, bend: 2,
    layers: [
      flash('#ffc83d', 2.8, 1.8, 0.2, { core: '#ffffff' }),
      { sprite: 'glint', life: 0.28, size: [[0, 1], [0.2, 3.4], [1, 0.4]], power: 5, color: '#ffe6a0', core: '#ffffff', alpha: 1, rot: 0.3, near: 0.6, vary: 0 },
      ring('#ffd25a', 3, 2.6, 0.3),
      ring('#ffffff', 2, 2, 0.22, { delay: 0.05 }),
      sparks(['#ffffff', '#ffd25a', '#ff9a2a'], 240, [4, 17], { drag: 2.6, life: [0.3, 1] }),
    ],
  },
  // ---- guns ----
  muzzle: {
    about: 'A shot leaves the barrel. Give dir', color: '#ffb84a', dir: [0, 0, 1], light: { power: 2, range: 7, seconds: 0.07, h: 0 },
    layers: [
      { sprite: 'flame', count: 3, go: 'dir', spread: 0.5, speed: [1.5, 3], turn: 'along', stretch: 0, tall: 2.3, life: [0.045, 0.075], size: [0.3, 0.42], power: 3, color: '#ffa030', core: '#fff6da', alpha: 1, stick: 1 },
      flare('#ffd890', 0.85, 4, 0.05, { stick: 1 }),
      { sprite: 'wisp', count: 4, delay: 0.03, go: 'dir', spread: 0.6, speed: [0.8, 2.4], drag: 4, life: [0.3, 0.7], size: [0.12, 0.6], color: '#cfcac4', alpha: [0.4, 0], keep: true },
      sparks(['#fff0c8', '#ffb030'], 36, [4, 13], { go: 'dir', spread: 0.6, life: [0.05, 0.22], size: [0.01, 0.006] }),
    ],
  },
  gun_smoke: { about: 'Smoke of a shot that hangs in the light. Give dir', color: '#b9b4ab', dir: [0, 0, 1], layers: [{ sprite: 'puff', count: 5, delay: [0.02, 0.1], go: 'dir', spread: 0.5, speed: [0.5, 1.6], drag: 2.6, life: [1.1, 2.4], size: [0.12, 0.95], color: '#b9b4ab', alpha: [[0, 0], [0.12, 0.2], [0.5, 0.1], [1, 0]], wear: [0.1, 0.8], spin: 0.4 }] },
  shell: { about: 'An empty cartridge flies out. dir is usually to the right', sfx: 'shell', color: '#d8a040', dir: [1, 0, 0], layers: [{ mesh: 'shell', count: 1, size: 0.11, vary: 0, color: '#d8a040', go: 'dir', spread: 0.4, speed: [2, 3], lift: [1.6, 2.6], life: [1.6, 2.4], bounce: 0.35 }] },
  hit_laser: {
    about: 'A beam burns into something. Lasts until stopped', color: '#ff4a3a', loop: true, light: { power: 1, range: 5, h: 0 },
    layers: [
      { sprite: 'glow', rate: 22, life: 0.12, size: 0.8, power: 1.6, color: '#ff4a3a', core: '#ffffff', alpha: 0.8, near: 0.45 },
      { sprite: 'glint', rate: 16, life: 0.09, size: [0.5, 0.9], power: 3, color: '#ff8a7a', core: '#ffffff', alpha: 1, near: 0.5 },
      sparks(['#ffffff', '#ff8a5a', '#ff3a1a'], 0, [2, 8], { rate: 420, count: undefined, go: 'dir', spread: 1.9 }),
      { sprite: 'wisp', rate: 9, life: [0.4, 0.8], go: 'up', speed: [0.6, 1.2], size: [0.14, 0.7], color: '#8a8683', alpha: [0.5, 0], keep: true, near: 0.4 },
    ],
  },
  // ---- water ----
  splash: { about: 'Something falls into water', sfx: 'splash', color: '#cfeaff', where: 'feet', layers: [...CROWN, { sprite: 'ring', turn: 'flat', life: 0.9, size: [0.6, 3.4], power: 0.6, lit: 1, color: '#ffffff', alpha: [0.3, 0], wear: [0.35, 0.95], add: 0.2 }, { sprite: 'ring', turn: 'flat', delay: 0.18, life: 1.1, size: [0.3, 2.6], power: 0.5, lit: 1, color: '#ffffff', alpha: [0.22, 0], wear: [0.4, 0.95], add: 0.2 }] },
  plunge: { about: 'The same without its flat rings, for water with waves', sfx: 'splash', color: '#cfeaff', where: 'feet', layers: CROWN },
  spray: {
    about: 'Water that something fast throws aside. dir: where to', sfx: 'splash', color: '#cfeaff', where: 'feet', layers: [
      { swarm: 'drop', count: 420, shape: 'disc', r: 0.3, go: 'dir', spread: 0.9, speed: [1.8, 7.8], life: [0.9, 1.4], size: 0.026, color: '#d8f0ff', away: 3 },
      { sprite: 'puff', count: 9, shape: 'ring', r: 0.3, go: 'dir', spread: 1, speed: [1.5, 3.5], gravity: 5, drag: 2, life: [0.3, 0.6], size: [0.2, 0.7], color: '#ffffff', alpha: [0.6, 0], wear: [0.05, 0.85], away: 3 },
    ],
  },
  bow: {
    about: 'Water that the bow of a ship throws aside, again and again. dir: where to', color: '#cfeaff', where: 'feet', layers: [
      { swarm: 'drop', count: 40, shape: 'disc', r: 0.35, go: 'dir', spread: 0.7, speed: [1.5, 5], life: [0.4, 0.8], size: 0.03, color: '#e8f6ff', away: 2 },
      { sprite: 'puff', count: 4, shape: 'disc', r: 0.3, go: 'dir', spread: 0.5, speed: [1.5, 4.5], gravity: 7, drag: 1, life: [0.22, 0.45], size: [0.3, 1], color: '#ffffff', alpha: [0.7, 0], wear: [0.05, 0.8], away: 2 },
    ],
  },
  paddle: {
    about: 'A hand, a foot or an oar goes into the water', color: '#cfeaff', where: 'feet', layers: [
      { swarm: 'drop', count: 60, shape: 'disc', r: 0.09, go: 'up', spread: 1, speed: [0.6, 2.4], life: [0.4, 0.7], size: 0.017, color: '#e2f4ff', away: 3 },
      { sprite: 'puff', count: 2, shape: 'disc', r: 0.07, go: 'up', spread: 1.2, speed: [0.3, 0.8], gravity: 3, drag: 2, life: [0.2, 0.38], size: [0.08, 0.3], color: '#ffffff', alpha: [0.38, 0], wear: [0.2, 0.95], away: 3 },
    ],
  },
  ripple: { about: 'Rings on still water', color: '#ffffff', where: 'feet', layers: [0, 0.22, 0.48].map((delay, i): L => ({ sprite: 'ring', turn: 'flat', delay, life: 1.3, size: [0.15, 2 - i * 0.35], power: 0.8, lit: 1, color: '#ffffff', alpha: [0.55, 0], add: 0.2, vary: 0 })) },
  bubbles: {
    about: 'Bubbles wobble upwards and pop', color: '#dff4ff', loop: true,
    layers: [
      { sprite: 'bubble', away: 2.2, rate: 9, shape: 'disc', r: 0.4, go: 'up', spread: 0.5, speed: [0.5, 1.1], swirl: 3, drag: 0.8, gravity: -0.6, life: [1.2, 2.4], size: [0.1, 0.2], vary: 0.55, power: 0.9, lit: 1, color: '#e2f6ff', alpha: [[0, 0], [0.1, 0.9], [0.97, 0.9], [1, 0]], add: 0.35, rot: 0, end: { sprite: 'ring', life: 0.14, size: [0.12, 0.3], power: 1, color: '#ffffff', count: 1 } },
    ],
  },
  drip: {
    about: 'A raindrop hits the ground', color: '#dcefff', where: 'feet',
    layers: [
      { sprite: 'drop', count: 4, turn: 'along', stretch: 0.03, go: 'up', spread: 1.2, speed: [1, 2], gravity: 12, life: [0.2, 0.32], size: 0.03, color: '#e6f4ff', alpha: 0.8 },
      { sprite: 'ring', turn: 'flat', h: 0.02, life: 0.35, size: [0.05, 0.35], power: 0.7, lit: 1, color: '#ffffff', alpha: [0.5, 0], add: 0.2 },
    ],
  },
  trickle: { about: 'Water that runs off wet clothes: a drop or two', color: '#dcefff', layers: [{ sprite: 'drop', count: 2, turn: 'along', stretch: 0.05, shape: 'ball', r: 0.03, go: 'up', spread: 1.6, speed: [0, 0.3], gravity: 11, life: [0.35, 0.5], size: 0.03, color: '#e6f4ff', alpha: 0.9 }] },
  wake: {
    about: 'Foam behind a boat or a swimmer', color: '#ffffff', loop: true, follow: true, where: 'feet',
    layers: [
      { sprite: 'puff', rate: 18, shape: 'disc', r: 0.35, go: 'flat', speed: [0.3, 0.9], drag: 2, life: [0.8, 1.5], size: [0.25, 0.9], color: '#ffffff', alpha: [[0, 0.7], [1, 0]], wear: [0.1, 0.85] },
      { sprite: 'ring', turn: 'flat', rate: 3, life: 1.5, size: [0.4, 2.6], power: 0.7, lit: 1, color: '#ffffff', alpha: [0.4, 0], add: 0.2 },
      { swarm: 'drop', rate: 150, shape: 'disc', r: 0.3, go: 'up', spread: 1.4, speed: [0.9, 3], life: [0.6, 0.9], size: 0.018, color: '#ecf8ff' },
    ],
  },
  fountain: {
    about: 'Water shoots up and falls back', sfx: 'river', color: '#cfeaff', loop: true, warm: true, where: 'feet',
    layers: [
      { swarm: 'drop', rate: 1700, shape: 'disc', r: 0.05, go: 'up', spread: 0.3, speed: [5.6, 7.7], gravity: 11, drag: 0.15, life: [2, 2.6], size: 0.026, color: '#d8f0ff' },
      { sprite: 'wisp', rate: 16, go: 'up', spread: 0.24, speed: [4.4, 6.4], gravity: 10, life: [0.8, 1.15], size: [0.16, 0.8], color: '#ffffff', alpha: [[0, 0.75], [0.6, 0.45], [1, 0]] },
      { sprite: 'puff', rate: 12, delay: 0.9, shape: 'disc', r: 1, go: 'up', spread: 1, speed: [0.3, 1], gravity: 2, life: [0.3, 0.6], size: [0.15, 0.5], color: '#ffffff', alpha: [0.35, 0], wear: [0.1, 0.8] },
    ],
  },
  // ---- the air around ----
  leaves: { about: 'Falling leaves around a place, or around a character it follows', color: '#c8641e', loop: true, warm: true, where: 'feet', layers: [falling({ swarm: 'leaf', rate: 40, h: 5.5, life: [7, 12], colors: ['#c8641e', '#d98a28', '#a8481c', '#8a7a2a'], alpha: [[0, 0], [0.05, 1], [0.92, 1], [1, 0]] })] },
  petals: { about: 'Blossom drifting on the wind', color: '#ffb7d0', loop: true, warm: true, where: 'feet', layers: [falling({ swarm: 'petal', rate: 90, h: 5.5, life: [7, 12], colors: ['#ff9cc0', '#ff7fae', '#ffc4d8'], alpha: [[0, 0], [0.05, 1], [0.92, 1], [1, 0]] })] },
  snow: {
    about: 'Snow falling around a place', color: '#ffffff', loop: true, warm: true, where: 'feet',
    layers: [
      falling({ swarm: 'snow', rate: 480, h: 7, life: [5, 8], go: 'any', speed: [0, 0.2], size: 0.034, color: '#ffffff' }),
      falling({ sprite: 'flake', rate: 10, h: 7, life: [4, 6], lift: [-1.3, -0.8], swirl: 1.2, drag: 0.3, wind: 1, size: 0.13, power: 0.9, lit: 1, color: '#ffffff', add: 0.1, spin: 1, bounce: 0 }),
    ],
  },
  feathers: { about: 'A few feathers burst and float down', color: '#ffffff', layers: [{ mesh: 'feather', count: 11, size: 0.27, vary: 0.4, color: '#f6f2ea', shape: 'ball', r: 0.3, speed: [1.2, 3], lift: [0.6, 2.2], life: [2.4, 4] }, cloud('#ffffff', 5, 0.7, [0.6, 1.6], { life: [0.3, 0.6] })] },
  motes: {
    about: 'Specks of dust floating in the light', color: '#fff2d0', loop: true, warm: true,
    layers: [
      falling({ sprite: 'dot', rate: 14, r: 5, h: 3, go: 'any', speed: [0.05, 0.2], swirl: 0.5, drag: 0.8, wind: 0.2, life: [4, 7], size: 0.022, vary: 0.6, power: [[0, 1.2], [0.3, 2], [0.5, 0.8], [0.8, 2], [1, 1]], lit: 1, color: '#fff2d0', add: 0.8 }),
    ],
  },
  fireflies: {
    about: 'Little lights that wander and blink', color: '#d8ff5a', loop: true, warm: true,
    layers: [
      falling({ sprite: 'dot', rate: 5, r: 6, h: 2.2, go: 'any', speed: [0.2, 0.6], swirl: 2.6, drag: 0.9, life: [4, 7], size: 0.09, power: 4, color: '#d8ff5a', core: '#ffffff', alpha: [0, 1, 0.1, 0.9, 1, 0.1, 0.9, 0.1, 1, 0], trail: { sprite: 'glow', rate: 5, life: 0.4, size: 0.34, power: 0.8, color: '#a8e02a', alpha: [0.5, 0] } }),
    ],
  },
  mist: {
    about: 'Low fog creeping over the ground', color: '#dfe6ea', loop: true, warm: true, where: 'feet',
    layers: [
      { sprite: 'wisp', rate: 3.2, shape: 'disc', r: 6, h: 0.5, go: 'any', speed: [0.1, 0.4], drag: 0.5, wind: 0.3, life: [6, 9], size: [3.4, 5.4], tall: 0.5, color: '#dfe6ea', alpha: [[0, 0], [0.3, 0.32], [0.7, 0.32], [1, 0]], rot: [-0.2, 0.2], soft: 0.4, warp: 0.6, crisp: -1 },
    ],
  },
  wind: {
    about: 'Streaks of moving air', color: '#ffffff', loop: true, warm: true, dir: [1, 0, 0.4],
    layers: [falling({ sprite: 'spark', rate: 9, r: 6, h: 3, go: 'dir', spread: 0.1, speed: [7, 11], swirl: 5, life: [0.7, 1.2], size: 0.06, stretch: 0.24, power: 1, lit: 1, color: '#ffffff', alpha: [0, 0.5, 0], add: 0.3 })],
  },
  // ---- joy ----
  confetti: {
    about: 'A burst of paper: winning, birthdays, opening a present', sfx: 'pop', color: '#ffd23f',
    layers: [
      flash('#fff0c0', 1.6, 1.4, 0.12),
      { mesh: 'paper', count: 26, size: 0.13, vary: 0.35, colors: PARTY, keep: true, go: 'dir', spread: 1.1, speed: [6, 13], drag: 1.9, gravity: 5, life: [2.4, 4.2] },
      { swarm: 'paper', count: 440, colors: PARTY, keep: true, speed: [4, 14], life: [3, 5], size: 0.055 },
    ],
  },
  fireworks: {
    about: 'A rocket climbs and bursts 13 m up in one of six colours', sfx: 'rocket', color: '#ffd23f',
    layers: [{
      sprite: 'glow', count: 1, go: 'up', spread: 0.16, speed: [17, 19.5], drag: 0.5, gravity: 5, life: [1, 1.25], size: 0.55, vary: 0, power: 2.5, color: '#ffe9b0', core: '#ffffff', keep: true, alpha: 1,
      trail: { sprite: 'dot', rate: 80, life: [0.25, 0.7], size: [0.13, 0.03], power: 3, color: ['#ffd98a', '#ff7a1a'], keep: true },
      end: [
        { sprite: 'glow', life: 0.4, size: [5, 13], power: [1.5, 0], colors: PARTY, keep: true },
        {
          sprite: 'spark', count: 60, shape: 'shell', r: 0.2, speed: [13.5, 15], drag: 1.9, gravity: 2.4, life: [1.1, 1.9], size: [[0, 0.18], [1, 0.05]], stretch: 0.11, power: [[0, 6], [0.12, 3.4], [0.65, 2.8], [1, 0]], colors: PARTY, keep: true, vary: 0.2,
          trail: { sprite: 'dot', rate: 8, life: [0.35, 0.8], size: [0.08, 0.03], power: [[0, 2.4], [1, 0]], color: '#ffd98a', gravity: 1.4, keep: true },
        },
        { swarm: 'spark', count: 520, shape: 'shell', r: 0.2, go: 'out', speed: [12, 16], drag: 1.9, gravity: 2.4, bounce: 0.2, life: [1, 2], size: [0.055, 0.02], stretch: 0.07, power: [[0, 6], [0.12, 3.6], [0.7, 3], [1, 0]], colors: PARTY, keep: true },
        { swarm: 'spark', count: 260, shape: 'shell', r: 0.2, go: 'out', speed: [5, 8], drag: 1.9, gravity: 2.4, bounce: 0.2, life: [0.9, 1.7], size: [0.05, 0.02], stretch: 0.07, power: [[0, 6], [0.6, 3.4], [1, 0]], color: ['#fff4d8', '#ffc45a'], keep: true },
        { sprite: 'glint', count: 42, delay: [0.6, 1.9], r: 7, lift: -0.8, life: [0.12, 0.3], size: [0, 0.8, 0], power: 4, color: '#fff2d0', core: '#ffffff', keep: true, alpha: 1 },
      ],
    }],
  },
  coins: {
    about: 'Coins burst out. Add to: hero and they fly to the player', sfx: 'coin', color: '#ffc531',
    layers: [{ mesh: 'coin', count: 13, life: [1.3, 2], go: 'up', spread: 1.1, speed: [4, 7], size: 0.27, vary: 0.1, color: '#ffc531', bounce: 0.45 }, glints('#ffe9a0', 10, 0.7, 0.45, { h: 0.5, delay: [0, 0.9] })],
  },
  gems: {
    about: 'Jewels burst out', sfx: 'gem', color: '#ff4d8d',
    layers: [
      { mesh: 'gem', count: 9, life: [1.4, 2.2], go: 'up', spread: 1.1, speed: [4, 6.6], size: 0.24, colors: ['#ff3d6e', '#3dd0ff', '#4ae07a', '#b86bff', '#ffd23f'], keep: true, bounce: 0.4 },
      glints('#ffffff', 12, 0.7, 0.45, { h: 0.5, delay: [0, 1] }),
    ],
  },
  sparkle: { about: 'A few glints: something is precious or clean', color: '#ffe08a', layers: [glints('#ffe08a', 12, 0.6, 0.55, { delay: [0, 0.9], shape: 'body', near: 0.25, power: 4 })] },
  stars: {
    about: 'Cartoon stars fly out', sfx: 'pickup', color: '#ffd21c',
    layers: [
      ring('#fff0a0', 1.9, 1.6, 0.25),
      { sprite: 'star', count: 11, speed: [2.6, 5.4], drag: 2.4, gravity: 5, life: [0.6, 1.1], size: [[0, 0.12], [0.2, 0.4], [0.7, 0.36], [1, 0]], power: 1.25, color: ['#ffd21c', '#ffa60a'], alpha: 1, spin: 4 },
      glints('#ffffff', 6, 0.7, 0.3),
    ],
  },
  hearts: {
    about: 'Hearts rise: love, thanks, a happy pet', color: '#ff4d7e', follow: true, where: 'head', seconds: 1,
    layers: [
      { sprite: 'heart', count: 1, rate: 6, shape: 'disc', r: 0.4, go: 'up', spread: 0.4, speed: [0.8, 1.4], swirl: 1.5, life: [0.9, 1.5], size: [[0, 0.05], [0.18, 0.32], [0.7, 0.28], [1, 0.2]], power: 1.15, color: ['#ff3d70', '#ff1f52'], alpha: [[0, 1], [0.7, 1], [1, 0]], rot: [-0.25, 0.25] },
    ],
  },
  notes: {
    about: 'Music notes float up', color: '#7a5cff', follow: true, loop: true, where: 'head',
    layers: [
      { sprite: 'note', rate: 3, shape: 'disc', r: 0.3, go: 'up', spread: 0.7, speed: [0.7, 1.1], swirl: 2.5, life: [1.2, 1.8], size: [[0, 0.05], [0.18, 0.42], [1, 0.36]], power: 1.1, colors: ['#ff3d6d', '#ffb01c', '#22b573', '#2a9df4', '#8a4bff'], keep: true, alpha: [[0, 1], [0.7, 1], [1, 0]], rot: [-0.3, 0.3] },
    ],
  },
  // ---- status and spells ----
  heal: {
    about: 'Health comes back', sfx: 'heal', color: '#3dff7e', follow: true, where: 'feet', seconds: 0.7, light: { power: 1.2, range: 6, seconds: 0.5, h: 1 }, layers: [
      { decal: 'halo', size: [0.6, 2.6], life: 0.9, power: 1.6, alpha: [1, 0], color: '#3dff7e' }, { sprite: 'pillar', life: 0.9, turn: 'up', size: [1.3, 2], tall: 1.7, power: 1, color: '#2ee86a', alpha: [0, 0.9, 0], stick: 1 }, { sprite: 'plus', count: 4, rate: 16, shape: 'ring', r: 0.62, h: 0.25, go: 'up', speed: [1.2, 2.4], life: [0.7, 1.15], near: 0.3, size: [[0, 0.05], [0.12, 0.46], [1, 0.26]], power: 0.95, color: '#1fe05e', add: 0, alpha: [[0, 1], [0.6, 1], [1, 0]], rot: 0, stick: 1 },
      motes(['#7dffac', '#1fd65e'], { rate: 220, shape: 'ring', r: 0.65, go: 'up', speed: [1, 2.6], orbit: 2.6, stick: 1, life: [0.6, 1.2], swirl: 2 }), glints('#e0ffe8', 6, 0.7, 0.35, { h: 0.9, stick: 1 }),
    ],
  },
  levelup: {
    about: 'A column of golden light: a new level, a new skill', sfx: 'levelup', color: '#ffc83d', follow: true, where: 'feet', seconds: 0.9, light: { power: 2, range: 10, seconds: 0.9, h: 1.4 }, layers: [
      { decal: 'circle', size: [2.4, 3.4], life: 1.5, power: 1.5, alpha: [[0, 1], [0.6, 1], [1, 0]], color: '#ffa81c' }, { decal: 'wave', size: [0.6, 6], life: 0.5, power: [1.8, 0], alpha: [1, 0], color: '#ffe08a' }, { sprite: 'pillar', life: 1.2, turn: 'up', size: [[0, 0.5], [0.15, 2.2], [1, 1.2]], tall: 2.6, power: [[0, 2], [1, 1]], color: '#ffb81c', core: '#fff6d8', alpha: [[0, 1], [0.5, 0.85], [1, 0]], stick: 1, vary: 0 },
      flash('#ffc83d', 3.6, 1.6, 0.3, { h: 1 }), { swarm: 'spark', rate: 240, shape: 'ring', r: 0.85, go: 'up', speed: [3, 8.5], gravity: 0, drag: 0.8, land: 'gone', life: [0.4, 0.85], size: 0.016, stretch: 0.05, power: 3, color: ['#ffe27a', '#ffae12'], stick: 1 }, ring('#ffe08a', 3, 2, 0.5, { turn: 'flat', h: 0.6, stick: 1 }), ring('#ffe08a', 2.6, 2, 0.5, { turn: 'flat', h: 1.5, delay: 0.18, stick: 1 }), glints('#fff4c8', 18, 1.1, 0.5, { h: 1.2, delay: [0.1, 1.2], stick: 1 }), { sprite: 'star', count: 7, delay: 0.1, go: 'up', spread: 1.4, speed: [3.4, 5.4], gravity: 5, drag: 1, life: [0.9, 1.3], size: [[0, 0.1], [0.2, 0.32], [1, 0]], power: 1.4, color: '#ffb81c', alpha: 1, spin: 4, h: 1 },
    ],
  },
  buff: {
    about: 'Stronger: arrows shoot upwards', sfx: 'powerup', color: '#ffa01c', follow: true, where: 'feet', seconds: 0.8, light: { power: 1.2, range: 6, seconds: 0.4, h: 1 },
    layers: [
      { decal: 'halo', size: [0.6, 2.4], life: 0.8, power: 1.6, alpha: [1, 0], color: '#ffa01c' },
      { sprite: 'arrow', rate: 13, shape: 'ring', r: 0.62, h: 0.1, go: 'up', speed: [1.8, 2.8], life: [0.55, 0.85], near: 0.3, size: [0.4, 0.62], power: 1.1, color: ['#ffa40c', '#ff5a00'], add: 0, alpha: [[0, 0], [0.15, 1], [0.6, 1], [1, 0]], rot: 0, stick: 1 },
      { swarm: 'spark', rate: 140, shape: 'ring', r: 0.7, go: 'up', speed: [2, 5.4], gravity: 0, land: 'gone', life: [0.3, 0.65], size: 0.014, stretch: 0.05, power: 3, color: ['#ffc45a', '#ff8a14'], stick: 1 },
    ],
  },
  debuff: {
    about: 'Weaker: arrows sink into the ground', sfx: 'curse', color: '#8a4bff', follow: true, where: 'feet', seconds: 0.8,
    layers: [
      { decal: 'halo', size: [2.6, 1], life: 0.8, power: 1.4, alpha: [1, 0], color: '#8a4bff' },
      { sprite: 'arrow', rate: 13, shape: 'ring', r: 0.62, h: 2, go: 'any', speed: 0, lift: [-2.6, -1.8], life: [0.6, 0.85], near: 0.3, size: [0.62, 0.4], power: 1.1, color: ['#8a48ff', '#4a10e0'], add: 0, alpha: [[0, 0], [0.15, 1], [0.6, 1], [1, 0]], rot: Math.PI, stick: 1 },
      { sprite: 'wisp', rate: 12, shape: 'ring', r: 0.5, h: 0.4, go: 'any', speed: [0.2, 0.5], life: [0.6, 1], size: [0.4, 1.1], color: '#3a2060', alpha: [0, 0.6, 0], stick: 0.8 },
    ],
  },
  aura: {
    about: 'Power streams up around a hero. Lasts until stopped', color: '#4cc9f0', loop: true, follow: true, where: 'feet', light: { power: 0.8, range: 6, h: 0.8 },
    layers: [
      { decal: 'halo', rate: 1.6, size: 2.3, life: 1.25, power: 1.3, alpha: [0, 1, 0], color: '#4cc9f0', stick: 1 },
      { swarm: 'spark', rate: 120, shape: 'ring', r: 0.72, go: 'up', speed: [1.2, 3.6], gravity: 0, land: 'gone', life: [0.4, 0.95], size: 0.014, stretch: 0.07, power: 2.6, color: ['#7fd8ff', '#2aa0ff'], stick: 1 },
      { sprite: 'wisp', rate: 14, shape: 'ring', r: 0.55, h: 0.2, go: 'up', speed: [0.9, 1.8], life: [0.6, 1], size: [0.6, 1.3], tall: 1.6, power: 0.95, color: '#1c7cff', alpha: [0, 0.85, 0], add: 0.4, stick: 1, rot: [-0.3, 0.3] },
      motes(['#a8ecff', '#4cc9f0'], { rate: 60, shape: 'ring', r: 0.8, go: 'up', speed: [0.6, 1.4], orbit: 2, stick: 1 }),
    ],
  },
  shield: {
    about: 'A bubble of energy. Lasts until stopped', sfx: 'shield', color: '#58c8ff', loop: true, follow: true, light: { power: 0.6, range: 5, h: 0.4 },
    layers: [
      { sprite: 'cage', rate: 1.6, life: 1.25, size: 2.5, vary: 0, power: 1.9, alpha: [0, 1, 0], color: '#58c8ff', stick: 1 },
      ring('#a8e4ff', 3, 2, 0.35),
      motes(['#a8e4ff', '#58c8ff'], { rate: 60, shape: 'shell', r: 1.2, speed: [0.1, 0.4], stick: 1 }),
    ],
  },
  portal: {
    about: 'A door of swirling energy, 2.7 m high, standing on the place. dir is the way it faces', sfx: 'teleport', color: '#7a3cff', loop: true, h: 1.35, dir: [0, 0, 1], light: { power: 1.6, range: 8, h: 0.3 }, layers: [
      { sprite: 'glow', rate: 3, life: 0.9, turn: 'flat', size: 3.8, power: 0.8, color: '#6a2cf0', alpha: [0, 1, 0], vary: 0, soft: 0.05, near: -0.1 }, { sprite: 'dot', rate: 4, life: 1, turn: 'flat', size: 2.75, color: '#1a0a4a', power: 0.5, core: '#0a0420', alpha: [0, 1, 0], add: 0, vary: 0, soft: 0.02, near: -0.05 }, { sprite: 'swirl', rate: 3, life: 1.5, turn: 'flat', size: [2.7, 2.2], power: 1.3, color: ['#8a4bff', '#4a1cd8'], core: '#c79bff', alpha: [0, 0.95, 0], spin: [-2.6, -1.8], soft: 0.02, add: 0.25, near: 0.03 },
      { sprite: 'ring', rate: 4, life: 0.9, turn: 'flat', size: [2.8, 2.65], power: 1.9, color: '#a060ff', alpha: [0, 1, 0], vary: 0.02, soft: 0.02, warp: 0.55, near: 0.05 }, { swarm: 'spark', rate: 460, shape: 'ring', r: 1.2, go: 'flat', speed: [0.1, 1.1], gravity: 0, land: 'gone', orbit: 3.4, life: [0.3, 0.8], size: [0.02, 0.008], stretch: 0.02, power: 5, color: ['#f0dcff', '#8a4bff'] }, motes(['#e6ccff', '#8a4bff'], { rate: 150, shape: 'disc', r: 1, go: 'dir', spread: 0.8, speed: [0.5, 1.6] }),
    ],
  },
  teleport: {
    about: 'Gone, or arrived, in a flash of light', sfx: 'teleport', color: '#5ce1ff', where: 'feet', light: { power: 3, range: 9, seconds: 0.35, h: 1 }, bend: 1.8, layers: [
      { decal: 'halo', size: [2.4, 0.4], life: 0.45, power: 2, alpha: [1, 0], color: '#5ce1ff' }, { sprite: 'pillar', life: 0.4, turn: 'up', size: [[0, 1.7], [0.25, 1], [1, 0.05]], tall: 3.1, power: [2.2, 1.6], color: '#2ac8ff', core: '#e8fbff', alpha: [1, 1, 0.6], vary: 0 }, flash('#5ce1ff', 3.2, 1.6, 0.22, { h: 1 }), ring('#b8f4ff', 2.6, 2.2, 0.3, { turn: 'flat', h: 0.1 }), ring('#b8f4ff', 2.1, 2.2, 0.3, { turn: 'flat', h: 1, delay: 0.05 }), ring('#b8f4ff', 1.5, 2.2, 0.3, { turn: 'flat', h: 1.9, delay: 0.1 }),
      { swarm: 'spark', count: 320, shape: 'line', h: 1.9, go: 'up', spread: 0.7, speed: [1.6, 9.5], gravity: 0, drag: 2, life: [0.25, 0.8], size: 0.016, stretch: 0.05, power: 4.5, color: ['#ffffff', '#5ce1ff', '#2a7cff'] }, { sprite: 'square', count: 18, shape: 'box', r: 0.4, h: 1.9, go: 'up', speed: [0.5, 2.4], life: [0.3, 0.8], size: [0.09, 0.02], power: 2, color: '#8ae8ff', rot: 0, alpha: 1, add: 0.5 },
    ],
  },
  summon: {
    about: 'A magic circle opens, then something arrives', sfx: 'magic', color: '#ff2a8a', where: 'feet', seconds: 1.1, light: { power: 1.8, range: 9, seconds: 0.6, h: 0.6 }, layers: [
      { decal: 'circle', size: [[0, 2.6], [0.1, 3.4], [1, 3.4]], life: 1.8, power: 1.5, alpha: [[0, 1], [0.75, 1], [1, 0]], color: '#ff2a8a', spin: 0.3 }, { swarm: 'spark', rate: 280, shape: 'ring', r: 1.55, go: 'up', speed: [1.2, 4.4], gravity: 0, land: 'gone', life: [0.35, 0.95], size: 0.015, stretch: 0.07, power: 3, color: ['#ff9cca', '#ff3d94'] }, { sprite: 'rune', rate: 7, shape: 'ring', r: 1.3, go: 'up', speed: [0.7, 1.3], life: [0.9, 1.4], size: 0.34, power: 2, color: '#ff8ac0', core: '#ffffff', alpha: FADE, rot: 0 },
      { ...flash('#ff5ca8', 4.6, 2, 0.3), delay: 1.05, h: 0.9 }, { sprite: 'pillar', delay: 1, life: 0.6, turn: 'up', size: [[0, 0.4], [0.2, 2.3], [1, 0.6]], tall: 2, power: 1.8, color: '#ff5ca8', core: '#fff0f8', alpha: [1, 0], vary: 0 }, cloud(['#ffe0ee', '#e8b8d0'], 12, 1.5, [1.6, 3.6], { delay: 1.08, shape: 'disc', r: 0.4 }), glints('#ffd8ea', 12, 1, 0.45, { delay: [1.05, 1.8], h: 0.9 }),
    ],
  },
  lightning: {
    about: 'A bolt strikes from the sky', sfx: 'thunder', color: '#7fb8ff', where: 'feet', light: { color: '#8ab8ff', power: 4.5, range: 24, seconds: 0.3, h: 2.4 }, shake: 0.45, bend: 2.5, layers: [
      { beam: 'lightning', count: 1, h: 15, size: 1.1, life: 0.32, power: 4, color: '#9cc8ff' }, { beam: 'lightning', count: 1, h: 15, size: 0.6, life: 0.2, delay: 0.1, power: 3, color: '#7fb8ff' }, scorch(1.8, 9), { decal: 'crack', size: [1.4, 2.4], life: 0.7, power: [4, 0], alpha: [1, 0], color: '#6fb0ff' }, flash('#6aa8ff', 4.4, 1.5, 0.18, { core: '#ffffff' }), flare('#a8ccff', 3.4, 4, 0.14),
      { sprite: 'bolt', count: 8, delay: [0.02, 0.35], life: [0.06, 0.13], shape: 'disc', r: 1.3, h: 0.2, size: [0.7, 1.2], tall: 1.5, power: 3, color: '#8fc4ff', core: '#ffffff', alpha: 1 }, sparks(['#ffffff', '#a8d4ff', '#4a8cff'], 280, [3, 14], { go: 'up', spread: 2.2 }), sweep('#a8a4a0', 9, 1.1, [3, 6], { keep: true }), pieces('rock', '#5a5450', 7, 0.11, [3, 7]),
    ],
  },
  frost: {
    about: 'Ice bursts out and freezes the ground', sfx: 'ice', color: '#8fd8ff', where: 'feet', light: { power: 2, range: 8, seconds: 0.35, h: 0.6 }, shake: 0.2, layers: [
      { decal: 'scorch', size: [[0, 1.6], [0.05, 4.2], [1, 4.2]], life: 5, alpha: [[0, 0], [0.04, 0.85], [0.6, 0.7], [1, 0]], color: '#cfeeff' }, { decal: 'wave', size: [0.5, 5.5], life: 0.4, power: [1.6, 0], alpha: [1, 0], color: '#bfeaff' }, flash('#8fd8ff', 3.4, 1.6, 0.2), { sprite: 'puff', count: 16, shape: 'ring', r: 0.4, go: 'flat', spread: 0.25, speed: [3, 7], drag: 4.5, life: [0.8, 1.5], size: [0.5, 1.7], color: ['#ffffff', '#cdeeff'], power: 0.22, lit: 1, add: 0, alpha: [[0, 0.8], [0.4, 0.5], [1, 0]], wear: [0.02, 0.7], gravity: 0.4 },
      { mesh: 'ice', count: 14, size: 0.3, vary: 0.5, color: '#a8e4ff', go: 'up', spread: 1.5, speed: [3, 7.5], life: [0.9, 1.6] }, grit(['#d8f4ff', '#8fd0f0'], 170, 0.035, [2, 8], { life: [1, 2.4] }), { swarm: 'snow', count: 260, shape: 'ring', r: 0.4, go: 'flat', spread: 0.8, speed: [1, 7], gravity: 3, drag: 3, life: [1.2, 3], size: 0.022, color: '#ffffff' }, { sprite: 'flake', count: 14, speed: [1.4, 4], drag: 3, gravity: 0.8, life: [0.8, 1.6], size: [0.1, 0.24], power: 1.6, color: '#e8f8ff', spin: 2 }, glints('#ffffff', 14, 1.2, 0.42, { h: 0.5, delay: [0, 1] }),
    ],
  },
  freeze: {
    about: 'Cold clings to a body. Lasts until stopped', color: '#8fd8ff', loop: true, follow: true,
    layers: [
      { sprite: 'shard', rate: 9, shape: 'body', life: [1.4, 2], size: [[0, 0], [0.12, 0.34], [0.85, 0.36], [1, 0]], vary: 0.5, color: ['#bfeaff', '#7ac8ff'], power: 0.35, lit: 1, alpha: 0.85, stick: 1, near: 0.2, rot: [-0.9, 0.9] },
      { sprite: 'wisp', rate: 14, shape: 'body', go: 'any', speed: [0.05, 0.25], lift: [-0.5, -0.1], life: [0.8, 1.4], size: [0.4, 1.1], color: '#cfeeff', power: 0.28, lit: 1, add: 0, alpha: [0, 0.6, 0], stick: 0.9, near: 0.2 },
      { sprite: 'flake', rate: 7, shape: 'body', go: 'any', speed: [0.1, 0.4], lift: [-0.6, -0.2], life: [0.8, 1.4], size: 0.12, power: 1.4, color: '#eaf8ff', spin: 1.5, stick: 0.7 },
      glints('#ffffff', 0, 0, 0.26, { count: undefined, rate: 9, delay: 0, shape: 'body', stick: 1 }),
    ],
  },
  poison: {
    about: 'A cloud of bad air with bubbles. Lasts until stopped', color: '#7bd621', loop: true, where: 'feet',
    layers: [
      { sprite: 'puff', rate: 11, shape: 'disc', r: 0.9, h: 0.3, go: 'up', spread: 1.4, speed: [0.15, 0.5], drag: 0.6, life: [1.4, 2.4], size: [0.6, 1.7], color: ['#8fe02a', '#4a8a1a'], power: 0.25, lit: 1, add: 0, alpha: [[0, 0], [0.25, 0.45], [1, 0]], wear: [0.05, 0.6], spin: 0.4 },
      { sprite: 'bubble', rate: 7, shape: 'disc', r: 0.8, h: 0.2, go: 'up', speed: [0.4, 0.9], swirl: 2, life: [0.7, 1.4], size: [0.07, 0.18], vary: 0.6, power: 1, color: '#b8ff4a', alpha: [[0, 0], [0.1, 1], [0.97, 1], [1, 0]], add: 0.3, rot: 0 },
      { sprite: 'skull', rate: 0.9, shape: 'disc', r: 0.6, h: 0.7, go: 'up', speed: [0.4, 0.6], life: 1.4, size: [0.2, 0.36], power: 0.9, color: '#d0ff7a', alpha: [0, 0.8, 0], rot: [-0.15, 0.15] },
    ],
  },
  holy: {
    about: 'Light from above: a blessing, a revival', sfx: 'heal', color: '#ffe08a', where: 'feet', follow: true, seconds: 1, light: { power: 2.2, range: 11, seconds: 0.9, h: 2 }, layers: [
      { decal: 'halo', size: [1, 3.4], life: 1.5, power: 1.8, alpha: [[0, 1], [0.6, 1], [1, 0]], color: '#ffe08a' }, { sprite: 'pillar', life: 1.5, turn: 'up', size: [[0, 0.4], [0.12, 2.2], [1, 1.8]], tall: 4, power: 1.3, color: '#ffd76a', core: '#fffbe8', alpha: [[0, 0], [0.12, 0.9], [0.6, 0.7], [1, 0]], vary: 0, stick: 1 }, { sprite: 'rays', life: 1.3, h: 1.6, size: [2.6, 4.4], power: 1.1, color: '#ffe9a8', alpha: [0, 0.8, 0], spin: 0.4, stick: 1, near: 0.4 },
      motes(['#fff0b8', '#ffc848'], { rate: 220, shape: 'box', r: 0.8, h: 3.4, go: 'any', speed: 0.1, lift: [-1.8, -0.6], life: [0.9, 1.5], swirl: 2, drag: 0.2 }), glints('#ffffff', 14, 1, 0.5, { h: 1.4, delay: [0, 1.3] }), { mesh: 'feather', count: 5, size: 0.24, color: '#fffaf0', keep: true, shape: 'disc', r: 0.7, h: 2.8, speed: [0.2, 0.6], life: [2, 3] },
    ],
  },
  charge: {
    about: 'Energy gathers before a big attack. Lasts until stopped', sfx: 'charge', color: '#5cc8ff', loop: true, follow: true, light: { power: 1.2, range: 6, h: 0 },
    layers: [
      { sprite: 'glow', rate: 14, life: 0.2, size: [0.8, 1.05], power: 1.8, color: '#3aa8ff', core: '#ffffff', alpha: [0, 0.9, 0], stick: 1, near: 0.6 },
      { swarm: 'spark', rate: 480, shape: 'shell', r: 1.5, go: 'in', gravity: 0, drag: 0, land: 'gone', life: [0.3, 0.7], size: [[0, 0.006], [0.6, 0.02], [1, 0.014]], stretch: 0.045, power: [1.5, 6], color: ['#3f8cff', '#d0f0ff'], alpha: [[0, 0], [0.3, 1], [1, 1]], stick: 1 },
      { sprite: 'ring', rate: 3, life: 0.45, size: [2.6, 0.2], power: [0.8, 2.6], color: '#4ab8ff', alpha: [0, 0.9], stick: 1, near: 0.6 },
      { sprite: 'bolt', rate: 9, life: 0.08, shape: 'ball', r: 0.3, size: [0.6, 0.9], tall: 1.3, power: 2.4, color: '#4ab8ff', core: '#ffffff', alpha: 1, stick: 1, near: 0.6 },
    ],
  },
  magic: {
    about: 'A playful puff of sparkles: a wand, a wish', sfx: 'magic', color: '#c050ff', light: { power: 1.6, range: 6, seconds: 0.35, h: 0 },
    layers: [
      flash('#c050ff', 2.6, 1.3, 0.25),
      { sprite: 'puff', count: 12, shape: 'ball', r: 0.25, speed: [1.6, 4], drag: 4, life: [0.45, 0.9], size: [0.4, 1.3], colors: ['#c060ff', '#ff5ac8', '#5a9cff'], power: 0.75, alpha: [[0, 0.9], [0.4, 0.6], [1, 0]], wear: [0, 0.9], add: 0.1 },
      { sprite: 'star', count: 9, speed: [1.6, 4], drag: 2.4, gravity: 2, life: [0.6, 1.1], size: [[0, 0.08], [0.2, 0.26], [1, 0]], power: 1.4, colors: ['#ffc81c', '#ff5ac8', '#3aa8ff'], alpha: 1, spin: 4 },
      glints('#ffffff', 14, 0.9, 0.4, { delay: [0, 0.8] }),
      motes('#c77dff', { count: 200, colors: ['#ff6ad0', '#8a9cff', '#ffd25a', '#c77dff'], power: [[0, 3], [0.7, 2.2], [1, 0]], speed: [1, 3.8], gravity: 1, life: [0.6, 1.4] }),
    ],
  },
  vortex: {
    about: 'Everything is drawn in: black holes, traps. Lasts until stopped', sfx: 'charge', color: '#7a4bff', loop: true, where: 'feet', light: { power: 1, range: 7, h: 0.6 },
    layers: [
      { decal: 'swirl', rate: 1.8, size: [5, 3], life: 1.6, power: 1.3, alpha: [0, 1, 0], color: '#7a4bff', spin: -3 },
      { decal: 'blob', rate: 2, size: 2, life: 1, color: '#05020c', alpha: [0, 0.9, 0], keep: true },
      { sprite: 'wisp', rate: 18, shape: 'ring', r: 2.4, h: 0.3, go: 'in', orbit: 3.2, life: [0.8, 1.2], size: [1.2, 0.2], power: 0.6, color: ['#4a2ab8', '#b08aff'], alpha: [0, 0.8, 0.8], add: 0.6 },
      { swarm: 'spark', rate: 440, shape: 'ring', r: 2.6, h: 0.2, go: 'in', gravity: 0, drag: 0, land: 'gone', orbit: 3.6, life: [0.6, 1.2], size: 0.016, stretch: 0.045, power: 4, color: ['#7a4bff', '#f0e4ff'], alpha: [0, 1, 1] },
      { sprite: 'glow', rate: 6, life: 0.4, h: 0.4, size: 1.1, power: 1, color: '#7a4bff', alpha: [0, 0.9, 0] },
    ],
  },
  sleep: {
    about: 'Z z z. Lasts until stopped', color: '#8ab8ff', loop: true, follow: true, where: 'head',
    layers: [{ sprite: 'zed', rate: 1.3, go: 'up', spread: 0.2, speed: 0.55, lift: 0.1, swirl: 0.6, life: 2, size: [0.12, 0.44], vary: 0.1, power: 1, color: '#3a7cff', alpha: [[0, 0], [0.15, 1], [0.7, 1], [1, 0]], rot: [-0.15, 0.25] }],
  },
  dizzy: {
    about: 'Stars circle the head. Lasts until stopped', color: '#ffd21c', loop: true, warm: true, follow: true, where: 'head',
    layers: [
      { sprite: 'star', rate: 2.4, even: true, shape: 'ring', r: 0.42, h: 0.12, orbit: 3.77, life: 1.6667, size: 0.33, vary: 0, power: 1, add: 0, color: '#ffc000', alpha: [[0, 0], [0.06, 1], [0.94, 1], [1, 0]], spin: 3, stick: 1 },
      { sprite: 'dot', rate: 24, even: true, shape: 'ring', r: 0.42, h: 0.12, orbit: 3.77, life: 0.35, size: [0.07, 0.02], power: 2, color: '#fff0a0', alpha: [0.6, 0], stick: 1 },
    ],
  },
  alert: {
    about: 'An exclamation mark pops up: seen!', sfx: 'beep', color: '#ff3b2f', follow: true, where: 'head',
    layers: [
      { sprite: 'bang', life: 0.9, h: 0.42, size: [[0, 0.2], [0.08, 0.95], [0.16, 0.7], [0.8, 0.72], [1, 0.5]], power: 1.3, color: '#ff2a1c', alpha: [[0, 1], [0.8, 1], [1, 0]], rot: 0, stick: 1, vary: 0, near: 0.4 },
      ring('#ff8a7a', 1.3, 1.6, 0.25, { h: 0.42, stick: 1 }),
    ],
  },
  question: {
    about: 'A question mark: lost, puzzled', sfx: 'blip', color: '#ffd23f', follow: true, where: 'head',
    layers: [{ sprite: 'what', life: 1.2, h: 0.42, size: [[0, 0.2], [0.08, 0.85], [0.16, 0.66], [0.8, 0.68], [1, 0.5]], power: 1.2, color: '#ffb30a', alpha: [[0, 1], [0.8, 1], [1, 0]], rot: [-0.1, 0.1], stick: 1, vary: 0, near: 0.4 }],
  },
  glitch: {
    about: 'Broken pixels: hacking, robots, simulations', sfx: 'beep', color: '#3dfcff', follow: true, seconds: 0.5,
    layers: [
      { sprite: 'square', rate: 130, shape: 'body', life: [0.05, 0.16], size: [0.14, 0.3], tall: 0.36, vary: 0.8, power: 1, colors: ['#00d0ff', '#ff10c8', '#ffffff', '#3dff3d'], keep: true, rot: 0, alpha: 1, add: 0, near: 0.35, crisp: 1 },
      { sprite: 'square', rate: 34, shape: 'body', life: [0.05, 0.1], size: [1, 1.7], tall: 0.035, vary: 0.5, power: 1.2, colors: ['#00d0ff', '#ff10c8', '#ffffff'], keep: true, rot: 0, alpha: 1, add: 0.1, near: 0.35, crisp: 1 },
    ],
  },
  swing: {
    about: 'The arc of a sword swept in front. dir is the way the fighter faces', sfx: 'swing', color: '#cfe8ff', dir: [0, 0, 1],
    layers: [
      { sprite: 'arc', life: 0.24, turn: 'level', size: [3.3, 3.8], heat: [[0, 0.2], [0.45, 1], [1, 2]], power: [2.6, 1.4], color: '#cfe8ff', core: '#ffffff', alpha: 1, vary: 0, soft: 0.1, add: 0.6, stick: 1 },
      { sprite: 'arc', life: 0.32, turn: 'level', size: [3, 3.5], heat: [[0, 0], [0.45, 0.95], [1, 2]], power: [1, 0.5], color: '#7fb4ff', alpha: 0.6, vary: 0, soft: 0.1, stick: 1 },
    ],
  },
  // ---- things ----
  pickup: {
    about: 'Something collected', sfx: 'pickup', color: '#ffd23f', light: { power: 0.8, range: 4, seconds: 0.2, h: 0 },
    layers: [ring('#fff0a8', 1.4, 2, 0.26), flash('#ffd23f', 1.2, 1.4, 0.16), glints('#fff6d0', 7, 0.45, 0.34, { delay: [0, 0.3] }), motes(['#fff6d0', '#ffd23f'], { count: 110, speed: [1.4, 3.2], lift: [0.4, 1.4], drag: 3, life: [0.35, 0.8] })],
  },
  appear: {
    about: 'Something pops into the world', sfx: 'pop', color: '#ffffff',
    layers: [cloud(['#ffffff', '#e8f0f8'], 16, 1.25, [1, 3], { shape: 'body', life: [0.35, 0.7], near: 0.25, keep: true, power: 0.22, lit: 1, add: 0 }), ring('#ffffff', 2.8, 1.3, 0.3, { lit: 0.5 }), glints('#ffffff', 10, 0.95, 0.42, { near: 0.3 })],
  },
  vanish: {
    about: 'Something is gone with a poof', sfx: 'pop', color: '#d8d2f0',
    layers: [
      cloud(['#e8e4f6', '#b8b0d8'], 17, 1.3, [0.6, 2.2], { shape: 'body', life: [0.45, 0.95], gravity: -1.4, near: 0.25, power: 0.22, lit: 1, add: 0 }),
      motes(['#e4dcff', '#b8a4ff'], { count: 110, power: [[0, 2], [0.7, 1.6], [1, 0]], shape: 'ball', r: 0.5, go: 'up', spread: 0.8, speed: [0.6, 2.2], life: [0.6, 1.3], gravity: -0.8 }),
      glints('#ffffff', 6, 0.6, 0.35),
    ],
  },
  loot: {
    about: 'A beam marks a treasure. Colour shows how rare it is. Lasts until stopped', color: '#ffb01c', loop: true, follow: true, where: 'feet', light: { power: 0.8, range: 5, h: 0.5 },
    layers: [
      { sprite: 'pillar', rate: 2, life: 1, turn: 'up', size: 0.8, tall: 5, power: 2, color: '#ff9a0a', core: '#ffe9a8', alpha: [0, 1, 0], vary: 0.05, stick: 1, add: 0.4 },
      { decal: 'halo', rate: 1.4, size: 1.5, life: 1.4, power: 1.4, alpha: [0, 1, 0], color: '#ffb01c', stick: 1 },
      motes(['#fff0c0', '#ffb01c'], { rate: 90, shape: 'disc', r: 0.4, go: 'up', speed: [0.6, 1.6], life: [0.8, 1.6], swirl: 1, stick: 1 }),
      glints('#fff6da', 0, 0.4, 0.3, { count: undefined, rate: 4, delay: 0, h: 0.35, stick: 1 }),
    ],
  },
} satisfies Record<string, FxRecipeOptions>
