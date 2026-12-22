// The world from above, painted once for minimaps.
import type { World } from './world'
import { Pass } from './bake'
import { GRID_GLSL } from './terrain'
import { WebGLRenderTarget } from 'three'

export interface WorldMap {
  /** The picture: x runs to the right, z runs down. */ image: HTMLCanvasElement; canvas: HTMLCanvasElement
  /** Corner with the smallest x and z, and the size, in metres. */ x: number; z: number; w: number; h: number
  /** [minX, minZ, maxX, maxZ]. */ bounds: [number, number, number, number]
}
/** @internal */
export function mapImage(w: World): WorldMap {
  const N = 512, g = w.g, half = w.size / 2, t = new WebGLRenderTarget(N, N, { depthBuffer: false }), sea = w.sea, c = sea ? sea.material.uniforms : null
  const pass = new Pass(g, GRID_GLSL + /* glsl */`uniform sampler2D tColor; uniform float uHalf, uLow; uniform vec3 uShallow, uDeep;
void main() { vec2 xz = ( vUv * 2.0 - 1.0 ) * uHalf, uv = gridUv( xz ); vec3 col = texture( tColor, uv ).rgb, n = groundN( uv ); float y = groundY( xz ), sh = clamp( 0.72 + dot( n, normalize( vec3( - 0.6, 0.55, - 0.6 ) ) ) * 0.62, 0.3, 1.5 ); col *= sh * 1.5; if ( y < uLow ) col = mix( mix( uShallow, col, 0.25 ), uDeep, smoothstep( 0.0, 3.0, uLow - y ) * 0.8 ) * 0.9; col += smoothstep( 0.25, 0.0, abs( y - uLow ) ) * 0.12; o = vec4( pow( clamp( col, 0.0, 1.0 ), vec3( 1.0 / 2.2 ) ), 1.0 ); }`, { ...w.ground.uniforms, uHalf: { value: half }, uLow: { value: w.level !== null && w.def.water !== 'ice' ? w.level : -1e4 }, uShallow: c?.uShallow ?? { value: [0, 0, 0] }, uDeep: c?.uDeep ?? { value: [0, 0, 0] } })
  pass.run(t); const px = new Uint8Array(N * N * 4); g.render.gl.readRenderTargetPixels(t, 0, 0, N, N, px); t.dispose(); pass.dispose()
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = N; const x = canvas.getContext('2d')!; x.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), N, N), 0, 0)
  // Pools, streams and falls that lie above the lake or the sea.
  const k = N / w.size; for (const q of g.water.all) if (q !== sea && q.alive) {
    const b = q.bounds, s = 2; x.fillStyle = q.tint; for (let j = Math.max(0, Math.floor((b[1] + half) * k)); j < Math.min(N, (b[3] + half) * k); j += s) for (let i = Math.max(0, Math.floor((b[0] + half) * k)); i < Math.min(N, (b[2] + half) * k); i += s) { const a = (i + 1) / k - half, d = (j + 1) / k - half; if (q.covers(a, d) && q.height(a, d) > w.height(a, d)) x.fillRect(i, j, s, s) }
  }
  const leaf = w.def.leaf ?? ['#2c4a24', '#5f8a3c']
  for (const p of w.plants.taken) if (p.item && p.r > 0.9 && Math.abs(p.x) < half && Math.abs(p.z) < half) { const a = (p.x + half) * k, b = (p.z + half) * k, r = Math.max(1.6, p.r * k * 0.85); x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.arc(a + r * 0.3, b + r * 0.3, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#a09c92' : leaf[0]; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#c4c0b4' : leaf[1]; x.beginPath(); x.arc(a - r * 0.2, b - r * 0.2, r * 0.6, 0, 7); x.fill() }
  return { image: canvas, canvas, x: -half, z: -half, w: w.size, h: w.size, bounds: [-half, -half, half, half] }
}
