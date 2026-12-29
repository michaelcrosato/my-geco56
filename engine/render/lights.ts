// All lamps of a picture in one list. Where there are many, the view is cut into cells, and every cell knows which lamps reach it: a street with a hundred lanterns costs each pixel only the two that light it.
import { Color, Vector3, type Camera, type Light, type PerspectiveCamera } from 'three'
import { warn } from '../core/errors'
import type { EyeValues } from '../gpu/globals'
import { cone, CONES, placeBox, placeCone, type ConeShadow } from './sun'

const X = 16, Y = 9, Z = 24, CELLS = X * Y * Z, EACH = 24, FEW = 6, NEAR = 0.6, FAR = 260
/** A light as the shaders know it. */
export interface Shine { at: Vector3; color: Color; power: number; range: number; decay: number; /** Which way a cone points. */ dir?: Vector3; /** Half the width of the cone, and of the part that is fully lit, in radians. */ outer?: number; inner?: number; torch?: boolean; /** Its shadow map, or -1. */ shade?: number; /** The box its light stays in. */ box?: { min: Vector3; max: Vector3 }; /** The window that its light comes out of, and how far that is before it. */ pane?: { min: Vector3; max: Vector3; deep: number }; /** The hole that its light comes through: its middle, the way to its right rim, half its height, and how far that is before the lamp. */ hole?: { at: Vector3; right: Vector3; high: number; round: boolean; deep: number }; /** What its shadow map does not show is dark: all of its light comes out of an opening. */ out?: { /** That of a mirror. */ glass?: boolean } }

const _v = new Vector3()
export class Lights {
  list = new Float32Array(EACH * 128); grid = new Uint32Array(CELLS + 4096); n = 0; private on: Shine[] = []; private count = new Uint16Array(CELLS); private at = new Uint32Array(CELLS); private rects: number[] = []; private hemi = new Vector3()
  /** What scenery of a game's own making brings along as three.js lights. */ readonly own: Shine[] = []; readonly sky = new Vector3(); readonly ground = new Vector3()
  /** What those of them see that throw shadows. They take the last of the maps for that (CONES), the engine's lamps the first. */ readonly cones: ConeShadow[] = []; private kept = new WeakMap<Light, ConeShadow>()
  /** Turns three.js lights into ours. */
  take(lights: Light[]) {
    this.own.length = this.cones.length = 0; this.sky.set(0, 0, 0); this.ground.set(0, 0, 0)
    for (const l of lights as any[]) {
      if (l.isSun || !(l.intensity > 0)) continue; const at = () => new Vector3().setFromMatrixPosition(l.matrixWorld)
      if (l.isPointLight) { this.own.push({ at: at(), color: l.color, power: l.intensity, range: l.distance, decay: l.decay }); if (l.castShadow) warn(`A PointLight${l.name && ` ("${l.name}")`} has castShadow, but lights that shine all around throw no shadows here.`, 'Take a SpotLight, or g.light({ pos, toward, cone: 2, shadow: true }).') }
      else if (l.isSpotLight) { l.target.updateWorldMatrix(true, false); const p = at(), dir = new Vector3().setFromMatrixPosition(l.target.matrixWorld).sub(p).normalize(); this.own.push({ at: p, color: l.color, power: l.intensity, range: l.distance, decay: l.decay, dir, outer: l.angle, inner: l.angle * (1 - l.penumbra), shade: this.shade(l, (c) => placeCone(p, dir, l.angle, l.distance || l.shadow.camera.far, c)) }) }
      else if (l.isRectAreaLight) this.own.push({ at: at(), color: l.color, power: l.intensity * l.width * l.height, range: 0, decay: 2, dir: new Vector3(0, 0, -1).transformDirection(l.matrixWorld), outer: 1.5, inner: 0.2 })
      else if (l.isDirectionalLight) { l.target.updateWorldMatrix(true, false); const p = at(), dir = new Vector3().setFromMatrixPosition(l.target.matrixWorld).sub(p).normalize(); this.own.push({ at: dir.clone().multiplyScalar(-1e5), color: l.color, power: l.intensity, range: 0, decay: 0, shade: this.shade(l, (c) => placeBox(p, dir, l.shadow.camera, c)) }) }
      else if (l.isHemisphereLight) { this.sky.add(_v.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity)); this.ground.add(_v.set(l.groundColor.r, l.groundColor.g, l.groundColor.b).multiplyScalar(l.intensity)) }
      else if (l.isAmbientLight) { this.sky.add(_v.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity)); this.ground.add(_v) }
    }
  }
  /** The number of the shadow map that such a light gets, or -1. */
  private shade(l: Light, place: (c: ConeShadow) => void): number {
    if (!l.castShadow) return -1; if (this.cones.length === CONES) { warn(`More than ${CONES} lights of the scene have castShadow: from the fifth on they shine through everything.`, 'Leave castShadow to those that matter most. Of the lamps of g.light({ toward, shadow: true }) the nearest throw shadows.'); return -1 }
    let c = this.kept.get(l); if (!c) this.kept.set(l, c = cone()); place(c); return CONES - this.cones.push(c)
  }
  /** Puts the lamps that an eye can see the light of into the list, the most important ones first if there are too many. cones: do the shaders know lamps that shine one way? Until they do (see Pipeline.turn) such a lamp shines all around, and gives no more light than its cone would hold. */
  sort(all: Shine[], cam: Camera, w: number, h: number, most: number, E: EyeValues, cones = true) {
    const eye = cam as PerspectiveCamera, view = cam.matrixWorldInverse, P = cam.projectionMatrix.elements, persp = !!eye.isPerspectiveCamera, on = this.on; on.length = 0; const seen: [number, Shine, number, number, number][] = []
    for (const s of all) { _v.copy(s.at).applyMatrix4(view); const z = -_v.z, r = s.range > 0 ? s.range : 1e6; if (!(z + r >= 0)) continue /* behind the eye, or nowhere: NaN */; if (persp && s.range > 0) { const kx = (1 + Math.abs(P[8])) / P[0], ky = (1 + Math.abs(P[9])) / P[5], d = Math.max(0.01, z + r); if (Math.abs(_v.x) - r > d * kx * 1.001 || Math.abs(_v.y) - r > d * ky * 1.001) continue } seen.push([_v.length() - r * 1.5, s, _v.x, _v.y, z]) }
    seen.sort((a, b) => a[0] - b[0]); seen.length = Math.min(seen.length, most); this.n = seen.length; if (this.list.length < this.n * EACH) this.list = new Float32Array(this.n * EACH * 2); const L = this.list
    seen.forEach(([, s], i) => {
      const a = i * EACH, b = s.pane ?? s.box, power = s.dir && !cones ? s.power * (1 - Math.cos(s.outer ?? 0.5)) / 2 : s.power; L[a] = s.at.x; L[a + 1] = s.at.y; L[a + 2] = s.at.z; L[a + 3] = s.range; L[a + 4] = s.color.r * power; L[a + 5] = s.color.g * power; L[a + 6] = s.color.b * power; L[a + 7] = s.decay
      if (s.dir) { L[a + 8] = -s.dir.x; L[a + 9] = -s.dir.y; L[a + 10] = -s.dir.z; L[a + 11] = Math.cos(s.outer ?? 0.5); L[a + 15] = s.torch ? 1 / (s.outer ?? 0.5) : Math.cos(Math.min(s.inner ?? 0, (s.outer ?? 0.5) - 1e-3)) }
      L[a + 12] = b ? b.min.x : -1e9; L[a + 13] = b ? b.min.y : -1e9; L[a + 14] = b ? b.min.z : -1e9; L[a + 16] = b ? b.max.x : 1e9; L[a + 17] = b ? b.max.y : 1e9; L[a + 18] = b ? b.max.z : 1e9; L[a + 19] = s.pane ? 3 : s.dir ? s.torch ? 2 : 1 : 0; L[a + 20] = s.shade ?? -1; L[a + 21] = s.pane?.deep ?? 0; L[a + 22] = s.out ? s.out.glass ? 2 : 1 : 0
      if (s.hole) { const { at, right, high, round, deep } = s.hole; L[a + 12] = at.x; L[a + 13] = at.y; L[a + 14] = at.z; L[a + 15] = high; L[a + 16] = right.x; L[a + 17] = right.y; L[a + 18] = right.z; L[a + 19] = 4; L[a + 21] = deep; L[a + 22] = round ? 1 : 0 }
    })
    const many = this.n > FEW, A = Z / Math.log2(FAR / NEAR); E.lamps.value.set(this.n, many ? 1 : 0, 0, 0); E.lampCells.value.set(X / w, Y / h, A, -A * Math.log2(NEAR)); if (!many) return
    const { count, at, rects } = this; count.fill(0); rects.length = 0; const slice = (z: number) => z <= NEAR ? 0 : Math.min(Z - 1, Math.max(0, Math.floor(A * Math.log2(z) - A * Math.log2(NEAR))))
    for (const [, s, x, y, z] of seen) {
      const r = s.range > 0 ? s.range : 1e6, [x0, x1] = persp ? span(x, z, r, P[0], P[8], X) : flat(x, r, P[0], P[12], X), [ya, yb] = persp ? span(y, z, r, P[5], P[9], Y) : flat(y, r, P[5], P[13], Y), y0 = Y - 1 - yb, y1 = Y - 1 - ya, z0 = slice(z - r), z1 = slice(z + r); rects.push(x0, x1, y0, y1, z0, z1)
      for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let i = x0, c = i + X * (j + Y * k); i <= x1; i++, c++) if (count[c] < 255) count[c]++
    }
    let sum = CELLS; for (let c = 0; c < CELLS; c++) { at[c] = sum; sum += count[c] } if (this.grid.length < sum) this.grid = new Uint32Array(sum * 2); const G = this.grid; for (let c = 0; c < CELLS; c++) { G[c] = at[c] * 256; count[c] = 0 }
    for (let l = 0; l < this.n; l++) { const o = l * 6; for (let k = rects[o + 4]; k <= rects[o + 5]; k++) for (let j = rects[o + 2]; j <= rects[o + 3]; j++) for (let i = rects[o], c = i + X * (j + Y * k); i <= rects[o + 1]; i++, c++) if (count[c] < 255) { G[at[c] + count[c]++] = l; G[c]++ } }
  }
}
/** Which cells across the screen a ball reaches that lies c to the side and z ahead. */
function span(c: number, z: number, r: number, k: number, off: number, n: number): [number, number] {
  const cell = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t * k - off) * 0.5 * n + 0.5 * n))), d = c * c + z * z - r * r; if (d <= 0 || z <= 0 && r > -z) return [0, n - 1]
  const t = Math.sqrt(d), lowBelow = z * t + r * c, highBelow = z * t - r * c; return [lowBelow > 0 ? cell((c * t - r * z) / lowBelow) : 0, highBelow > 0 ? cell((c * t + r * z) / highBelow) : n - 1]
}
function flat(c: number, r: number, k: number, off: number, n: number): [number, number] { const cell = (x: number) => Math.min(n - 1, Math.max(0, Math.floor((x * k + off) * 0.5 * n + 0.5 * n))); return [cell(c - r), cell(c + r)] }
