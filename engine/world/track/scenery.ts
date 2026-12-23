// What stands around tracks that have no landscape: a skyline for streets, giant toys for the nursery floor.
import { BoxGeometry, Color, InstancedMesh, Material, Matrix4, MeshStandardMaterial, Quaternion, ShaderChunk, Vector3 } from 'three'
import type { Rng } from '../../core/math'
import { egg, lathe, rbox, type P3 } from '../../kit/garage/bodyshop'
import type { Furniture, Spot } from './furniture'

/** A place beside the road: how far it is from every stretch of it, and the ground there. */
export interface Site { /** Places beside the road, about every so many metres on both sides, this far from its edge. */ along(step: number, away: number): { x: number; z: number; yaw: number }[]; /** Metres to the nearest edge of the road. */ clear(x: number, z: number): number; ground(x: number, z: number): number }
export interface Tower { x: number; y: number; z: number; yaw: number; w: number; h: number; d: number; color: string }
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), Y = new Vector3(0, 1, 0), WALLS = ['#d8c4a0', '#c2694a', '#8fa8bd', '#eadfca', '#a5563f', '#9cc0c4', '#e0a868', '#7f93ad', '#d98d6a', '#f0d9a8']

/** Rows of buildings: low ones near the road, towers behind. */
export function skyline(site: Site, rng: Rng, neon: boolean): Tower[] {
  const out: Tower[] = [], add = (step: number, away: () => number, w: [number, number], h: [number, number]) => { for (const a of site.along(step, 0)) {
    const W = rng.range(...w), D = rng.range(...w), r = Math.hypot(W, D) / 2, far = away() + D / 2, x = a.x + Math.sin(a.yaw) * far, z = a.z + Math.cos(a.yaw) * far
    if (site.clear(x, z) < r + 5 || out.some((o) => Math.hypot(o.x - x, o.z - z) < (r + Math.hypot(o.w, o.d) / 2) * 0.82)) continue
    out.push({ x, y: site.ground(x, z) - 0.5, z, yaw: a.yaw, w: W, d: D, h: rng.range(...h) * (rng.chance(0.12) ? 1.6 : 1), color: neon ? rng.pick(['#1b1e30', '#22253c', '#171a28', '#2a2440']) : rng.pick(WALLS) })
  } }
  add(26, () => rng.range(9, 14), [13, 22], neon ? [14, 34] : [9, 24]); add(34, () => rng.range(42, 66), [18, 30], [30, 74]); add(60, () => rng.range(95, 130), [24, 38], [50, 110]); return out
}
/** Draws towers with rows of windows that light up when it gets dark. */
export function towers(list: Tower[], neon?: [string, string]): InstancedMesh {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = new MeshStandardMaterial({ roughness: 1 }), u = { tN1: { value: new Color(neon?.[0] ?? '#000000') }, tN2: { value: new Color(neon?.[1] ?? '#000000') } }
  mat.name = 'towers'; mat.onBeforeCompile = function (this: any, sh: any, r: any) {
    (Material.prototype.onBeforeCompile as any).call(this, sh, r); Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 tP, tN, tS; flat varying float tId;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntS = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ); tP = position * tS; tN = normal; tId = fract( sin( dot( instanceMatrix[ 3 ].xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5 );')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 tP, tN, tS; flat varying float tId; uniform vec3 tN1, tN2; float tHash( vec2 p ) { return fract( sin( dot( p, vec2( 41.31, 289.17 ) ) + tId * 91.7 ) * 7331.73 ); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec3 tA = abs( tN ), tGlow = vec3( 0.0 ); float tRough = 0.85, night = 1.0 - smoothstep( 0.25, 1.1, max( gSunColor.r, gSunColor.g ) );
        if ( tA.y > 0.5 ) diffuseColor.rgb = mix( diffuseColor.rgb * 0.35, vec3( 0.2 ), 0.5 );
        else {
          float u = tA.x > 0.5 ? tP.z : tP.x, w = tA.x > 0.5 ? tS.z : tS.x, y = tP.y, h = tS.y; vec2 cell = tId < 0.34 ? vec2( 3.4, 3.6 ) : tId < 0.7 ? vec2( 2.3, 3.4 ) : vec2( 1.7, 3.6 );
          float n = floor( ( w - 1.2 ) / cell.x ), pad = ( w - n * cell.x ) * 0.5, shop = step( y, 4.4 ); vec2 q = vec2( ( u + w * 0.5 - pad ) / cell.x, ( y - 4.6 ) / cell.y ); if ( shop > 0.5 ) { n = floor( w / 4.6 ); q = vec2( ( u + w * 0.5 ) / ( w / n ), ( y - 0.9 ) / 3.0 ); }
          vec2 id = floor( q ), f = fract( q ), aa = fwidth( q ) + 1e-4, frame = shop > 0.5 ? vec2( 0.07, 0.1 ) : tId < 0.34 ? vec2( 0.2, 0.22 ) : tId < 0.7 ? vec2( 0.24, 0.18 ) : vec2( 0.05, 0.14 );
          vec2 in2 = smoothstep( frame - aa, frame + aa, f ) * ( 1.0 - smoothstep( 1.0 - frame - aa, 1.0 - frame + aa, f ) ); float inside = step( 0.0, q.x ) * step( q.x, n ) * step( 0.0, q.y ) * step( y, h - 1.7 ), far = smoothstep( 0.35, 1.0, max( aa.x, aa.y ) ), pane = inside * mix( in2.x * in2.y, 0.4, far );
          float lit = shop > 0.5 ? 1.0 : step( 0.52, tHash( id + floor( tN.xz * 2.0 + 0.5 ) ) ); lit = mix( lit, 0.45, far ); vec3 warm = mix( vec3( 1.0, 0.72, 0.4 ), vec3( 0.75, 0.88, 1.0 ), step( 0.72, tHash( id * 1.7 + 3.0 ) ) );
          float ledge = max( step( h - 1.1, y ), step( abs( y - 4.6 ), 0.22 ) ), grime = 0.86 + 0.14 * smoothstep( 0.0, 9.0, y ); diffuseColor.rgb *= grime * ( 1.0 + ledge * 0.14 ) * ( 0.95 + 0.1 * tHash( vec2( floor( y / cell.y ), 1.0 ) ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.045, 0.07, 0.1 ), vec3( 0.12, 0.2, 0.28 ), tHash( id ) ), pane ); tRough = mix( tRough, 0.12, pane ); tGlow = warm * pane * lit * night * ( shop > 0.5 ? 1.7 : 1.05 );
          #ifdef NEON
            float e = min( w * 0.5 - abs( u ), min( h - y, y ) ), side = step( 0.5, tId ); vec3 tube = mix( tN1, tN2, side ); tGlow = tGlow * 0.55 + tube * ( exp( - e * e * 14.0 ) * 2.6 + exp( - e * 1.3 ) * 0.22 ) + mix( tN2, tN1, side ) * exp( - pow( ( mod( y, 14.0 ) - 7.0 ) / 0.16, 2.0 ) ) * 1.3 * step( 0.4, fract( tId * 7.0 ) );
          #endif
        }`)
      .replace('#include <roughnessmap_fragment>', ShaderChunk.roughnessmap_fragment.replace('float roughnessFactor = roughness;', 'float roughnessFactor = tRough;')).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tGlow;')
  }
  if (neon) mat.defines = { NEON: 1 }; mat.customProgramCacheKey = () => `geco-towers${neon ? 'n' : ''}`
  const m = new InstancedMesh(box, mat, list.length); list.forEach((t, i) => { m.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(Y, t.yaw), _s.set(t.w, t.h, t.d))); m.setColorAt(i, new Color(t.color)) }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noCollide = true; m.name = 'towers'; return m
}

const LIE: P3 = [0, 0, Math.PI / 2]
/** Things from a toy box, metres tall, scattered around the track. */
export function toys(F: Furniture, site: Site, rng: Rng, count: number) {
  const kinds = [
    F.shape((s) => { s.put(rbox(5, 5, 5, 0.5, 3), 'own', { at: [0, 2.5, 0] }); for (const [x, y, z, a, b] of [[0, 2.5, 2.52, 0, 0], [0, 2.5, -2.52, Math.PI, 0], [2.52, 2.5, 0, Math.PI / 2, 0], [-2.52, 2.5, 0, -Math.PI / 2, 0], [0, 5.02, 0, 0, -Math.PI / 2]] as const) s.put(rbox(3.9, 3.9, 0.12, 0.05), 'white', { at: [x, y, z], rot: [b, a, 0] }) }, 1),
    F.shape((s) => { const w = { c: '#e8b98a', r: 0.7 }; s.put(lathe([[0, 6.6], [0.9, 6.6], [0.9, -4.6]], 6), 'own', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0.9, -4.6], [0.24, -6.6], [0, -6.6]], 12), w, { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0.245, -6.6], [0.02, -7.35], [0, -7.35]], 12), 'dark', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0, 7.5], [0.95, 7.5], [0.95, 6.55], [0, 6.55]], 18), 'steel', { at: [0, 0.8, 0], rot: LIE }); s.put(lathe([[0, 8.6], [0.7, 8.6], [0.9, 8.3], [0.9, 7.45]], 18), { c: '#f59ab0', r: 0.8 }, { at: [0, 0.8, 0], rot: LIE }) }, 1),
    F.shape((s) => { s.put(egg(2.6, 2.6, 2.6, { seg: 30 }), 'own', { at: [0, 2.6, 0], rot: [0.5, 0, 0.35] }); s.put(lathe([[2.44, -1.02], [2.61, -0.5], [2.655, 0], [2.61, 0.5], [2.44, 1.02]], 34, 2), 'white', { at: [0, 2.6, 0], rot: [0.5, 0, 0.35] }) }, 1.2),
    F.shape((s) => { let y = 0; for (const [w, h, d, a, c] of [[9, 1.5, 6.4, 0, 'own'], [8, 1.2, 5.8, 0.25, 'accent'], [6.6, 1.7, 4.8, -0.2, 'paint']] as const) { s.put(rbox(w, h, d, 0.14), c, { at: [0, y + h / 2, 0], rot: [0, a, 0] }); s.put(rbox(w - 0.3, h - 0.36, d, 0.04), 'white', { at: [0.32, y + h / 2, 0.06], rot: [0, a, 0] }); y += h } }, 1),
    F.shape((s) => { s.put(rbox(3.6, 3.6, 3.6, 0.55, 4), 'white', { at: [0, 1.8, 0] }); const dot = (x: number, y: number, z: number, r: P3) => s.put(egg(0.34, 0.34, 0.08, { seg: 14 }), 'dark', { at: [x, y, z], rot: r }); dot(0, 1.8, 1.79, [0, 0, 0]); for (const a of [-0.85, 0.85]) { dot(1.79, 1.8 + a, a, [0, Math.PI / 2, 0]); dot(-1.79, 1.8 + a, a, [0, Math.PI / 2, 0]); for (const b of [-0.85, 0.85]) { dot(a, 1.8 + b, -1.79, [0, 0, 0]); dot(a, 3.59, b, [Math.PI / 2, 0, 0]) } } dot(-1.79, 1.8, 0, [0, Math.PI / 2, 0]) }, 1),
  ], sizes = [3.6, 8.4, 2.7, 5.6, 2.6], spots: Spot[][] = kinds.map(() => []), all: { x: number; z: number; r: number }[] = []
  for (const a of rng.shuffle(site.along(17, 0))) { if (all.length >= count) break; const k = rng.weighted({ 0: 3, 1: 2.4, 2: 2, 3: 1.6, 4: 1.6 }) as any as number, s = rng.range(0.8, 1.35), r = sizes[k] * s, far = r + rng.range(5, 22), x = a.x + Math.sin(a.yaw) * far, z = a.z + Math.cos(a.yaw) * far; if (site.clear(x, z) < r + 3 || all.some((o) => Math.hypot(o.x - x, o.z - z) < r + o.r + 1)) continue; all.push({ x, z, r }); spots[k].push({ x, y: site.ground(x, z), z, yaw: rng.range(0, 6.28), s, color: rng.pick(['#e8322c', '#2f7de0', '#ffc814', '#37b34a', '#ff7ab8', '#8a4fe0', '#ff8a1f']) }) }
  kinds.forEach((g, k) => F.many(g, spots[k], { chunk: 1e4 }))
}
