// What each kind of track is made of and what stands beside it.
export type TrackStyle = 'asphalt' | 'city' | 'dirt' | 'desert' | 'beach' | 'jungle' | 'snow' | 'ice' | 'castle' | 'lava' | 'toy' | 'candy' | 'neon' | 'space' | 'rainbow'
export type Barrier = 'tyres' | 'rail' | 'wall' | 'fence' | 'bales' | 'snowbank' | 'stones' | 'blocks' | 'light' | 'none'
/** Patterns the road shader can draw. */
export const PATTERNS = ['asphalt', 'earth', 'sand', 'snow', 'ice', 'planks', 'cobbles', 'plastic', 'panels', 'glow'] as const
export interface StyleDef {
  pattern: typeof PATTERNS[number]
  /** Two colours the surface wanders between, its grain, and how rough it is. */ a: string; b: string; grain: number; rough: number
  /** Name in SURFACES: how it drives, and beside it. */ on: string; off: string
  /** Edge lines and middle line: colour, or none. */ line?: string; middle?: string
  /** Kerbs in bends, in two colours. Every road has them: a bend is seen by them from far away. */ kerb?: [string, string]
  /** A band of painted stones all along both edges, light and dark by turns, for roads without a painted line: what tells the road from what lies beside it. */ edge?: [string, string]
  /** Ground beside it when there is no landscape, and between road and barrier. */ side: [string, string]
  /** Bare earth at the road's edge, where it meets a landscape. */ soil?: [string, string]
  /** Strength of the dark band tyres leave on the racing line. */ wear: number
  /** Light given off by lines and edges. */ glow?: number
  barrier: Barrier; /** All the way round, or only where a driver would fly off. */ closed?: boolean
  /** Landscape to make when the game has none: a biome for g.world, or none for a road in the air. */ biome?: string; time?: string; /** Changes to the sky of that biome. */ sky?: Record<string, any>
  /** A stream of lava on either side instead of a shoulder. */ molten?: boolean
  /** Colours of arches, boards, stands and flags. */ trim: [string, string, string]
  /** Lamps along the road. */ lamps?: 'post' | 'neon' | 'torch' | 'cane' | /** Striped poles that show the edge of a road in the snow. */ 'stake'
  /** Metres of ground between the road and the barrier. */ verge: number
  /** What holds up a bridge. */ deck: string
}
export const STYLES: Record<TrackStyle, StyleDef> = {
  asphalt: { pattern: 'asphalt', a: '#4a4d54', b: '#5d6068', grain: 0.5, rough: 0.88, on: 'road', off: 'grass', line: '#f4f4ee', middle: '#f4f4ee', kerb: ['#d9262b', '#f4f4ee'], side: ['#6fa046', '#8cb556'], wear: 0.6, barrier: 'tyres', biome: 'meadow', trim: ['#d9262b', '#f4f4ee', '#1f6fe5'], verge: 3.2, deck: '#a7a9ad' },
  city: { pattern: 'asphalt', a: '#3c3f46', b: '#494c54', grain: 0.4, rough: 0.8, on: 'road', off: 'road', line: '#f4f4ee', middle: '#f2c230', edge: ['#f1ede4', '#e0342f'], side: ['#8b9097', '#a0a5ab'], kerb: ['#e0342f', '#f4f4ee'], wear: 0.4, barrier: 'wall', closed: true, trim: ['#1f6fe5', '#f4f4ee', '#ffc814'], lamps: 'post', verge: 2.2, deck: '#8d9096' },
  dirt: { pattern: 'earth', a: '#8a5f3c', b: '#a87a50', grain: 0.9, rough: 0.97, on: 'dirt', off: 'grass', side: ['#8f9a4c', '#a8a85c'], edge: ['#fbf3dc', '#d8542a'], kerb: ['#d8542a', '#fbf3dc'], wear: 0.55, barrier: 'fence', biome: 'savanna', trim: ['#e2741f', '#f6ecd6', '#3f7d3a'], verge: 3.4, deck: '#8a6a48' },
  desert: { pattern: 'earth', a: '#dcb98c', b: '#ecd2a8', grain: 0.8, rough: 0.96, on: 'packed', off: 'sand', side: ['#d9a566', '#e4b87c'], soil: ['#c28a50', '#dba76c'], edge: ['#fffaf0', '#14807f'], kerb: ['#14807f', '#fffaf0'], wear: 0.45, barrier: 'stones', biome: 'canyon', trim: ['#c8452a', '#f6e6c4', '#1fa3a3'], verge: 4, deck: '#a8764a' },
  beach: { pattern: 'sand', a: '#d8bd86', b: '#ead4a2', grain: 0.7, rough: 0.95, on: 'packed', off: 'sand', side: ['#ecd9a8', '#f3e4bb'], soil: ['#d9c08c', '#ecd8a8'], edge: ['#ffffff', '#f0523a'], kerb: ['#f0523a', '#ffffff'], wear: 0.5, barrier: 'none', biome: 'beach', trim: ['#ff6a4d', '#fdf6e3', '#12b5cb'], lamps: 'torch', verge: 4, deck: '#a97e50' },
  jungle: { pattern: 'cobbles', a: '#8d8a78', b: '#a3a08c', grain: 0.6, rough: 0.92, on: 'road', off: 'mud', side: ['#5d7a35', '#6f8c3e'], edge: ['#fff0c2', '#c8431f'], kerb: ['#c8431f', '#fff0c2'], wear: 0.3, barrier: 'stones', biome: 'jungle', trim: ['#d6a22c', '#f1e6c8', '#2f7d4a'], lamps: 'torch', verge: 3, deck: '#7f7a68' },
  snow: { pattern: 'snow', a: '#86a9d2', b: '#a3c0e2', grain: 0.5, rough: 0.7, on: 'piste', off: 'snow', side: ['#eef4fb', '#ffffff'], soil: ['#dbe6f2', '#f4f8fd'], edge: ['#e03a1a', '#ffffff'], kerb: ['#e03a1a', '#ffffff'], wear: 0.9, barrier: 'snowbank', closed: true, biome: 'snow', trim: ['#e8431f', '#ffffff', '#1f6fe5'], lamps: 'stake', verge: 2.4, deck: '#9fb0c2' },
  ice: { pattern: 'ice', a: '#8fc6e6', b: '#c2e4f6', grain: 0.3, rough: 0.12, on: 'ice', off: 'snow', side: ['#eef4fb', '#ffffff'], soil: ['#dbe6f2', '#f4f8fd'], edge: ['#e0245e', '#ffffff'], kerb: ['#e0245e', '#ffffff'], wear: 0.2, barrier: 'snowbank', closed: true, biome: 'snow', time: 'morning', trim: ['#1f8fe5', '#ffffff', '#7a5cff'], lamps: 'stake', verge: 2.4, deck: '#9cc3da' },
  castle: { pattern: 'cobbles', a: '#8b8791', b: '#a09ca6', grain: 0.5, rough: 0.86, on: 'road', off: 'grass', side: ['#6f8f45', '#7f9f50'], edge: ['#fff3d6', '#7a2fb0'], kerb: ['#7a2fb0', '#fff3d6'], wear: 0.3, barrier: 'stones', biome: 'autumn', trim: ['#7a2fb0', '#f1e6c8', '#d6a22c'], lamps: 'torch', verge: 3, deck: '#86828c' },
  lava: { pattern: 'cobbles', a: '#6d6769', b: '#857d80', grain: 0.7, rough: 0.9, on: 'road', off: 'rock', side: ['#352c2c', '#4a3c38'], soil: ['#241c1c', '#3a2d2a'], kerb: ['#ff6a1a', '#1c1618'], wear: 0.2, glow: 1.2, line: '#ff6a1a', barrier: 'stones', closed: true, biome: 'volcano', sky: { time: 18.2, tint: '#ffb98a', haze: 0.45 }, molten: true, trim: ['#ff5a1f', '#2a2426', '#ffc23d'], lamps: 'torch', verge: 2.6, deck: '#3a3233' },
  toy: { pattern: 'plastic', a: '#ff8a1f', b: '#ff9a35', grain: 0.05, rough: 0.28, on: 'road', off: 'boards', line: '#fff6e0', side: ['#2f7de0', '#3a8af0'], wear: 0.08, barrier: 'blocks', closed: true, trim: ['#2f7de0', '#ffd21f', '#e8322c'], verge: 0.6, deck: '#2f7de0' },
  candy: { pattern: 'plastic', a: '#f7b6d2', b: '#fbc9df', grain: 0.1, rough: 0.4, on: 'road', off: 'grass', line: '#ffffff', kerb: ['#e8436f', '#ffffff'], side: ['#8fdcb0', '#a6e8c2'], wear: 0.1, barrier: 'blocks', biome: 'cherry', trim: ['#e8436f', '#ffffff', '#4fc3e8'], lamps: 'cane', verge: 3, deck: '#c98a5a' },
  neon: { pattern: 'glow', a: '#12131f', b: '#1a1c2e', grain: 0.2, rough: 0.22, on: 'road', off: 'road', line: '#22e0ff', middle: '#ff2fa8', side: ['#0b0c16', '#101224'], kerb: ['#ff2fa8', '#12131f'], wear: 0, glow: 3.2, barrier: 'light', closed: true, time: 'night', trim: ['#ff2fa8', '#22e0ff', '#7a4dff'], lamps: 'neon', verge: 1.2, deck: '#23253a' },
  space: { pattern: 'panels', a: '#39404d', b: '#485062', grain: 0.2, rough: 0.35, on: 'road', off: 'road', line: '#7fe3ff', side: ['#2a303c', '#323947'], kerb: ['#ff8a3d', '#e8f2ff'], wear: 0.05, glow: 2, barrier: 'light', closed: true, time: 'space', trim: ['#7fe3ff', '#ff8a3d', '#c9d2dd'], verge: 0.8, deck: '#59627a' },
  rainbow: { pattern: 'glow', a: '#ffffff', b: '#ffffff', grain: 0, rough: 0.15, on: 'road', off: 'road', line: '#ffffff', side: ['#ffffff', '#ffffff'], wear: 0, glow: 1.4, barrier: 'light', closed: true, time: 'space', trim: ['#ff4fa3', '#ffe14d', '#4fc3ff'], verge: 0.6, deck: '#c9d2ff' },
}
