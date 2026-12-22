// Everything between the edge of the ground and the sky: far hills, peaks, mesas and islands, on a ring of points that
// stand evenly spread in the view.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Vector4 } from 'three'
import type { Game } from '../game'
import { smooth } from '../core/math'
import { GLOBALS, ownPaint } from '../render/chunks'
import { COVER_GLSL } from './bake'
import { RULES_GLSL, type Ground } from './ground'
import { gullies, type Land } from './land'

export interface HorizonLook { /** How much forest covers the far hills, 0..1. */ wood?: number; /** Colour of that forest, from shade to light. */ leaf?: [string, string]; erode?: number; /** Height where snow begins on far peaks, in metres. */ snow?: number }
const FAR = 1080

export function horizon(g: Game, land: Land, ground: Ground, look: HorizonLook): Mesh {
  const t = land.t, low = g.render.quality.name === 'low', A = low ? 200 : 460, R = low ? 16 : 38, r0 = t.reach * 0.86, wood = look.wood ?? 0, n = A * (R + 1), seed = land.tools.seed
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), W = new Float32Array(n), idx = new Uint32Array(A * R * 6), H = new Float32Array(n)
  const sky = (x: number, z: number, cell: number) => { const e = cell * 0.5, h = land.full(x, z); if (!look.erode) return h; const gx = (land.full(x + e, z) - land.full(x - e, z)) / cell, gz = (land.full(x, z + e) - land.full(x, z - e)) / cell; return h + gullies(x, z, gx, gz, cell, seed) * look.erode * 1.7 }
  for (let r = 0, k = 0; r <= R; r++) {
    const d = r0 * (FAR / r0) ** (r / R), cell = Math.max(d * 6.283 / A, 6)
    for (let a = 0; a < A; a++, k++) {
      const v = (a + (r & 1) * 0.5) / A * 6.283, x = Math.sin(v) * d, z = Math.cos(v) * d, inside = t.reach - Math.max(Math.abs(x), Math.abs(z)), end = smooth(FAR * 0.8, FAR, d); let h = sky(x, z, cell); if (d < t.reach * 1.9) { const v = land.valley(x, z, h); if (h - v > 0.5) W[k] = 1; h = v }
      // Under the ground's own edge it dips out of sight; at the very end it sinks below the skyline.
      if (inside > 0) h -= 2 + smooth(0, 26, inside) * 14; h -= end * end * 40; H[k] = h; P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = z
    }
  }
  for (let r = 0, k = 0; r <= R; r++) for (let a = 0; a < A; a++, k++) {
    const l = r * A + (a + A - 1) % A, q = r * A + (a + 1) % A, i = Math.max(0, r - 1) * A + a, o = Math.min(R, r + 1) * A + a, ax = P[q * 3] - P[l * 3], ay = P[q * 3 + 1] - P[l * 3 + 1], az = P[q * 3 + 2] - P[l * 3 + 2], bx = P[o * 3] - P[i * 3], by = P[o * 3 + 1] - P[i * 3 + 1], bz = P[o * 3 + 2] - P[i * 3 + 2]
    let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const s = (ny < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= s; ny *= s; nz *= s; N[k * 3] = nx; N[k * 3 + 1] = ny; N[k * 3 + 2] = nz
    const x = P[k * 3], z = P[k * 3 + 2], steep = Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(ny, 0.05), dry = land.o.level === null || H[k] > land.o.level + 2, bank = W[k], c = wood * (1 - smooth(0.55 + bank, 1 + bank, steep)) * Math.max(bank, smooth(-0.55, -0.1, land.tools.n(x, z, 110, 3, 14))) * (dry ? 1 : 0); W[k] = c
    if (c > 0 && Math.max(Math.abs(x), Math.abs(z)) > t.reach) P[k * 3 + 1] += c * (5 + 4 * land.tools.n(x, z, 26, 2, 15))
  }
  let q = 0; for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const i = r * A + a, j = r * A + (a + 1) % A, k = i + A, l = j + A; if (r & 1) { idx[q++] = i; idx[q++] = l; idx[q++] = j; idx[q++] = i; idx[q++] = k; idx[q++] = l } else { idx[q++] = i; idx[q++] = k; idx[q++] = j; idx[q++] = j; idx[q++] = k; idx[q++] = l } }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setAttribute('normal', new BufferAttribute(N, 3)); geo.setAttribute('aWood', new BufferAttribute(W, 1)); geo.setIndex(new BufferAttribute(idx, 1))
  const m = new MeshLambertMaterial(); m.name = 'horizon'; const c = (look.leaf ?? ['#23401c', '#5f8a34']).map((x) => ({ value: new Color(x) }))
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, ground.uniforms, { uLeafA: c[0], uLeafB: c[1], uSnow: { value: look.snow ?? 1e5 } }, ownPaint(m))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWood; varying float vWood; varying vec3 vAt; varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = aWood; vAt = position; vNo = normal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tGroundA; uniform vec4 uGrassFar; uniform vec3 uLeafA, uLeafB; uniform float uSnow; varying float vWood; varying vec3 vAt; varying vec3 vNo;\n${RULES_GLSL}`)
      .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + COVER_GLSL)
      .replace('#include <map_fragment>', /* glsl */`{ vec3 n = normalize( vNo ); Spot s = lookAround( vAt.xz ); s.b = texture( tNoise, vAt.xz * 0.009 + vAt.y * 0.004 ); float w[6]; layerWeights( vAt, sqrt( 1.0 - n.y * n.y ) / max( n.y, 0.05 ), vec4( 0.5, 0.0, 0.0, 1.0 ), s, w ); vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 6; i ++ ) { if ( w[ i ] < 0.004 ) continue; vec3 a = textureLod( tGroundA, vec3( 0.5, 0.5, float( i ) ), 12.0 ).rgb; a *= a; if ( i == 2 ) a *= rockBands( vAt.y, vAt.xz, s ) * ( 0.7 + 0.6 * texture( tNoise, vec2( vAt.x + vAt.z * 0.6, vAt.y * 0.8 ) * 0.0066 ).r ); if ( i == 0 && uGrassFar.w > 0.5 ) a = mix( a, uGrassFar.rgb, 0.75 ); c += a * w[ i ]; }
  c *= bigTint( s, 0.0 ); { // Crags: ribs down the steep faces, ledges across them, snow where it can lie. Laid on from two fixed sides, for coordinates that follow the slope would swirl like wood.
    float st = sqrt( 1.0 - n.y * n.y ), side = smoothstep( 0.35, 0.65, abs( n.x ) / max( 1e-3, abs( n.x ) + abs( n.z ) ) ); vec4 k1 = mix( texture( tNoise, vec2( vAt.x * 0.0085, vAt.y * 0.0022 ) ), texture( tNoise, vec2( vAt.z * 0.0085 + 0.37, vAt.y * 0.0022 ) ), side ), k2 = mix( texture( tNoise, vec2( vAt.x * 0.0024, vAt.y * 0.013 ) + 0.4 ), texture( tNoise, vec2( vAt.z * 0.0024, vAt.y * 0.013 ) + 0.7 ), side ), k3 = texture( tNoise, vAt.xz * 0.006 );
    float crag = ( k1.r - 0.5 ) * 0.85 + ( k2.g - 0.5 ) * 0.6 + ( k1.b - 0.35 ) * 0.25; c *= mix( 1.0, clamp( 0.97 + crag, 0.55, 1.4 ), w[ 2 ] ); c = mix( c, vec3( 0.8, 0.86, 0.95 ) * ( 0.88 + 0.24 * k3.r ), smoothstep( uSnow, uSnow + 26.0, vAt.y + ( k3.r - 0.5 ) * 60.0 + crag * 22.0 ) * smoothstep( 0.93, 0.72, st + crag * 0.12 ) ); }
  vec4 lf = texture( tNoise, vAt.xz * 0.031 + vAt.y * 0.02 ); c = mix( c, mix( uLeafA, uLeafB, smoothstep( 0.25, 0.8, lf.b * 0.6 + lf.g * 0.5 ) ), smoothstep( 0.25, 0.6, vWood + ( lf.r - 0.5 ) * 0.5 ) ); diffuseColor.rgb = covered( c, n.y * ( 1.0 - 0.45 * vWood ), lf.r ); }`)
      .replace('#include <normal_fragment_maps>', '{ vec2 e = texture2D( tNoise, vAt.xz * 0.02 + vAt.y * 0.011 ).rg - 0.5; vec2 e2 = texture2D( tNoise, vAt.xz * 0.0055 + vAt.y * vec2( 0.004, 0.009 ) ).rg - 0.5; normal = normalize( normal + ( viewMatrix * vec4( e.x, 0.0, e.y, 0.0 ) ).xyz * ( 0.45 + 0.8 * vWood ) + ( viewMatrix * vec4( e2.x, 0.3 * e2.x, e2.y, 0.0 ) ).xyz * 1.1 * ( 1.0 - vWood ) * smoothstep( 0.95, 0.75, normalize( vNo ).y ) ); }')
  }
  m.customProgramCacheKey = () => 'geco-horizon'
  const mesh = new Mesh(geo, m); mesh.name = 'horizon'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.noCollide = mesh.userData.noRoof = true; mesh.receiveShadow = false; return mesh
}
