// Everything between the edge of the ground and the sky: far hills, peaks, mesas and islands, on a ring of points that
// stand evenly spread in the view.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial } from 'three'
import type { Game } from '../game'
import { Kept } from '../core/kept'
import { smooth } from '../core/math'
import { hook } from '../gpu/shader'
import type { Ground } from './ground'
import type { Land } from './land'
import { gullies } from './wide/nature'

export interface HorizonLook { /** How much forest covers the far hills, 0..1. */ wood?: number; /** Colour of that forest, from shade to light. */ leaf?: [string, string]; erode?: number; /** Height where snow begins on far peaks, in metres. */ snow?: number }
const FAR = 1080

const known = new Kept<ReturnType<typeof ring>>(2, 'horizon')
/** Its points, how they face, how much forest is on them, and how they hang together. */
function ring(land: Land, look: HorizonLook, low: boolean) {
  const t = land.t, A = low ? 200 : 460, R = low ? 16 : 38, r0 = t.reach * 0.86, wood = look.wood ?? 0, n = A * (R + 1), seed = land.tools.seed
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
  return { P, N, W, idx }
}
export function horizon(g: Game, land: Land, ground: Ground, look: HorizonLook): Mesh {
  const low = g.render.quality.name === 'low', { P, N, W, idx } = known.get([land.key, JSON.stringify(land.o.river), low, look.wood, look.erode].join('|'), () => ring(land, look, low), land.known)
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setAttribute('normal', new BufferAttribute(N, 3)); geo.setAttribute('aWood', new BufferAttribute(W, 1)); geo.setIndex(new BufferAttribute(idx, 1))
  const m = new MeshLambertMaterial(), [leafA, leafB] = (look.leaf ?? ['#23401c', '#5f8a34']).map((x) => ({ value: new Color(x) })); m.name = 'horizon'
  hook(m, { name: 'horizon', uniforms: { ...ground.uniforms, uLeafA: leafA, uLeafB: leafB, uSnow: { value: look.snow ?? 1e5 } }, attrs: 'aWood: f32', vary: 'wood: f32', defs: '#include rules, dusted, season\n', vertex: 'v.wood = in.aWood;', surface: HILLS })
  const mesh = new Mesh(geo, m); mesh.name = 'horizon'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.noCollide = mesh.userData.noRoof = true; mesh.receiveShadow = false; mesh.renderOrder = 810 /* after the ground: see terrain.ts */; return mesh
}
const HILLS = /* wgsl */`
  let at = v.at; let up = normalize(v.face); let steep = sqrt(max(0.0, 1.0 - up.y * up.y)); var a = lookAround(at.xz); a.b = textureSample(tNoise, tNoiseS, at.xz * 0.009 + at.y * 0.004); let w = layerWeights(at, steep / max(up.y, 0.05), vec4f(0.5, 0, 0, 1), a); let rough = textureSample(tNoise, tNoiseS, vec2f(at.x + at.z * 0.6, at.y * 0.8) * 0.0066).r; var c = vec3f(0);
  for (var i = 0; i < 6; i++) { if (w[i] < 0.004) { continue; } var l = textureSampleLevel(tGroundA, tGroundAS, vec2f(0.5), i, 12.0).rgb; l *= l; if (i == 2) { l *= rockBands(at.y, a) * (0.7 + 0.6 * rough); } if (i == 0 && m.uGrassFar.w > 0.5) { l = mix(l, m.uGrassFar.rgb, 0.75); } c += l * w[i]; }
  c *= bigTint(a, 0.0);
  { // Crags: ribs down the steep faces, ledges across them, snow where it can lie. Laid on from two fixed sides, for coordinates that follow the slope would swirl like wood.
    let side = smoothstep(0.35, 0.65, abs(up.x) / max(1e-3, abs(up.x) + abs(up.z))); let k1 = mix(textureSample(tNoise, tNoiseS, vec2f(at.x * 0.0085, at.y * 0.0022)), textureSample(tNoise, tNoiseS, vec2f(at.z * 0.0085 + 0.37, at.y * 0.0022)), side);
    let k2 = mix(textureSample(tNoise, tNoiseS, vec2f(at.x * 0.0024, at.y * 0.013) + 0.4), textureSample(tNoise, tNoiseS, vec2f(at.z * 0.0024, at.y * 0.013) + 0.7), side); let k3 = textureSample(tNoise, tNoiseS, at.xz * 0.006).r; let crag = (k1.r - 0.5) * 0.85 + (k2.g - 0.5) * 0.6 + (k1.b - 0.35) * 0.25;
    c *= mix(1.0, clamp(0.97 + crag, 0.55, 1.4), w[2]); c = mix(c, vec3f(0.8, 0.86, 0.95) * (0.88 + 0.24 * k3), smoothstep(m.uSnow, m.uSnow + 26.0, at.y + (k3 - 0.5) * 60.0 + crag * 22.0) * smoothstep(0.93, 0.72, steep + crag * 0.12));
  }
  let leaf = textureSample(tNoise, tNoiseS, at.xz * 0.031 + at.y * 0.02); c = mix(c, mix(m.uLeafA, m.uLeafB, smoothstep(0.25, 0.8, leaf.b * 0.6 + leaf.g * 0.5)), smoothstep(0.25, 0.6, v.wood + (leaf.r - 0.5) * 0.5));
#if SEASON
  c = seasonedLow(c);
#endif
  s.albedo = dusted(c, up.y * (1.0 - 0.45 * v.wood), leaf.r);
  let e = textureSample(tNoise, tNoiseS, at.xz * 0.02 + at.y * 0.011).rg - 0.5; let e2 = textureSample(tNoise, tNoiseS, at.xz * 0.0055 + at.y * vec2f(0.004, 0.009)).rg - 0.5;
  s.normal = normalize(s.normal + vec3f(e.x, 0, e.y) * (0.45 + 0.8 * v.wood) + vec3f(e2.x, 0.3 * e2.x, e2.y) * (1.1 * (1.0 - v.wood) * smoothstep(0.95, 0.75, up.y)));`
