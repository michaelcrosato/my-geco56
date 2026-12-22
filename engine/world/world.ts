// g.world: one line makes a landscape. This file holds the World object and the options; the parts are in the files beside it.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { check, pickNamed } from '../core/errors'
import { BIOMES, type BiomeName } from './biomes'
import { Ground } from './ground'
import { peek } from './bake'
import { Land } from './land'
import { Terrain } from './terrain'
import { GrassField } from './grass'
import { Water } from './water'
import { Plants } from './plants'
import { SPECIES } from './species'
import { Rng } from '../core/math'
import { Frustum, Matrix4 } from 'three'

export interface WorldOptions {
  biome?: BiomeName
  size?: number
  seed?: number | string
  hills?: number
  height?: (x: number, z: number, natural: number) => number
}
export class World {
  terrain: Terrain; land: Land; ground: Ground; fields: GrassField[] = []; sea?: Water; plants: Plants
  constructor(readonly g: Game, o: WorldOptions) {
    const b = pickNamed(BIOMES, o.biome ?? 'meadow', 'biome', 'g.world')
    const T0 = performance.now(); let seed = 0; for (const c of String(o.seed ?? g.seed)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0
    this.terrain = new Terrain(g, o.size ?? 200)
    this.land = new Land(this.terrain, { shape: b.shape, edge: b.edge, horizon: b.horizon, far: b.far, erode: b.erode, level: b.level, hills: o.hills ?? 1, seed, river: b.river, lakes: b.lakes, trails: b.trails, trail: b.trail, cover: b.cover, patchy: b.patchy, height: o.height })
    this.land.sculpt(); const T1 = performance.now(); this.terrain.finish(); const T2 = performance.now()
    this.ground = new Ground(g, this.terrain, b.ground, b.level ?? -1e4); const T3 = performance.now()
    g.scene.add(this.terrain.build(this.ground.material)); g.terrainHeight = (x, z) => this.terrain.height(x, z)
    const src = { uniforms: this.ground.uniforms, height: (x: number, z: number) => this.terrain.height(x, z), half: this.terrain.half + 30 }
    for (const l of b.grass) { const f = new GrassField(g, src, l); this.fields.push(f); g.scene.add(f.root) }
    const far = this.fields[0]?.far ?? 1; this.ground.uniforms.uFade.value.z = far * 0.62; this.ground.uniforms.uFade.value.w = far * 0.95
    if (b.level !== null && b.water !== 'ice') { this.sea = new Water(g, { level: b.level, kind: b.water, waves: b.waves }, this.terrain); this.ground.uniforms.uCaustic.value.x = b.water === 'lava' ? 0 : 1 }
    const T4 = performance.now(); this.plants = new Plants(g, this.terrain, this.ground, { crystals: b.crystals, mossy: b.mossy, glow: b.glow }); this.plants.grow(b.plants, this.land, seed, 1)
    console.log('plants', (performance.now() - T4).toFixed(0), this.plants.crowd.count, 'copies', this.plants.crowd.groups.size, 'kinds')
    console.log(`sculpt ${(T1 - T0).toFixed(0)} finish ${(T2 - T1).toFixed(0)} ground ${(T3 - T2).toFixed(0)} build ${(performance.now() - T3).toFixed(0)}`)
    ;(window as any).pk = [peek(g, this.ground.tColor, 500, 500), peek(g, (this.ground as any).a, 50, 50, 1, 0), peek(g, (this.ground as any).a, 50, 50, 1, 2), peek(g, (this.ground as any).b, 50, 50, 1, 2), peek(g, this.ground.uniforms.tNoise.value, 40, 40)]
    try { (g as any).sky(b.sky) } catch (e) { console.log(String(e)); (g as any).sky({ time: 15 }) }
  }
}
declare module '../game' { interface Game { /** Makes a landscape. */ world(o?: WorldOptions): World } }
const F: Frustum[] = [], PM = new Matrix4()
let live: World | undefined; const eyes: Vector3[] = []
export const worldPlugin: Plugin = {
  name: 'world', order: 0,
  install(g) { g.world = (o = {}) => live = new World(g, check(o, 'WorldOptions', 'g.world')) },
  frame(g, dt, alpha) { if (live) { live.sea?.frame(alpha); live.ground.uniforms.uSeaTime.value = g.time; eyes.length = 0; for (const r of g.render.rigs) eyes.push(r.three.position); live.terrain.frame(eyes, 56); const cams = g.render.rigs.map((r) => r.three), fr = cams.map((c, i) => { c.updateMatrixWorld(); c.aspect = g.render.width / g.render.height; c.updateProjectionMatrix(); return (F[i] ??= new Frustum()).setFromProjectionMatrix(PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)) }); for (const f of live.fields) f.frame(cams, fr); live.plants.crowd.frame(cams, fr) } },
  sceneEnd(g) { live = undefined; g.terrainHeight = undefined },
}
