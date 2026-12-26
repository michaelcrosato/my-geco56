// The world from above, painted once for minimaps.
import { Vector3 } from 'three'
import { effect } from '../render/passes'
import type { World } from './world'

export interface WorldMap {
  /** The picture: x runs to the right, z runs down. */ image: HTMLCanvasElement; canvas: HTMLCanvasElement
  /** Corner with the smallest x and z, and the size, in metres. */ x: number; z: number; w: number; h: number
  /** [minX, minZ, maxX, maxZ]. */ bounds: [number, number, number, number]
  /** @internal How often its picture has come from the graphics card. */ turn: number
}
const MAP = /* wgsl */`#include grid
fn paint(uv0: vec2f, px: vec2f) -> vec4f {
  let xz = (uv0 * 2.0 - 1.0) * m.uHalf; let uv = gridUv(xz); let y = groundY(xz); var c = textureSample(tColor, tColorS, uv).rgb * (clamp(0.72 + dot(groundN(uv), normalize(vec3f(-0.6, 0.55, -0.6))) * 0.62, 0.3, 1.5) * 1.5);
  if (y < m.uLow) { c = mix(mix(m.uShallow, c, 0.25), m.uDeep, smoothstep(0.0, 3.0, m.uLow - y) * 0.8) * 0.9; } c += smoothstep(0.25, 0.0, abs(y - m.uLow)) * 0.12; return vec4f(pow(clamp(c, vec3f(0), vec3f(1)), vec3f(1.0 / 2.2)), 1);
}`
/** @internal The canvas is there at once, and the picture on it as soon as the graphics card has handed it over: a moment later. was: a map to paint anew. */
export function mapImage(w: World, was?: WorldMap): WorldMap {
  const N = 512, { pipeline, gpu } = w.g.render, half = w.size / 2, sea = (w.sea?.material as any)?.uniforms, u = <T>(value: T) => ({ value }), canvas = was?.canvas ?? document.createElement('canvas'), t = gpu.pictures.sheet('map', N, N, 'rgba8unorm')
  const fx = effect('map', MAP, { ...w.ground.uniforms, uHalf: u(half), uLow: u(w.level !== null && w.def.water !== 'ice' ? w.level : -1e4), uShallow: sea?.uShallow ?? u(new Vector3()), uDeep: sea?.uDeep ?? u(new Vector3()) }); pipeline.paint(fx, t); fx.dispose(); if (!was) canvas.width = canvas.height = N
  const map: WorldMap = { image: canvas, canvas, x: -half, z: -half, w: w.size, h: w.size, bounds: [-half, -half, half, half], turn: was?.turn ?? 0 }
  w.g.assets.expect(gpu.pictures.read(t.tex).then((px) => { t.dispose(); canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), N, N), 0, 0); mark(w, canvas); map.turn++ }, () => t.dispose() /* the card was lost: the next who asks gets another */))
  return map
}
/** Water that lies above the lake or the sea, trees and rocks. */
function mark(w: World, canvas: HTMLCanvasElement) {
  const N = canvas.width, half = w.size / 2, k = N / w.size, x = canvas.getContext('2d')!
  for (const q of w.g.water.all) if (q !== w.sea && q.alive) {
    const b = q.bounds, s = 2; x.fillStyle = q.tint; for (let j = Math.max(0, Math.floor((b[1] + half) * k)); j < Math.min(N, (b[3] + half) * k); j += s) for (let i = Math.max(0, Math.floor((b[0] + half) * k)); i < Math.min(N, (b[2] + half) * k); i += s) { const a = (i + 1) / k - half, d = (j + 1) / k - half; if (q.covers(a, d) && q.height(a, d) > w.height(a, d)) x.fillRect(i, j, s, s) }
  }
  const leaf = w.def.leaf ?? ['#2c4a24', '#5f8a3c']
  for (const p of w.plants.taken) if (p.item && p.r > 0.9 && Math.abs(p.x) < half && Math.abs(p.z) < half) { const a = (p.x + half) * k, b = (p.z + half) * k, r = Math.max(1.6, p.r * k * 0.85); x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.arc(a + r * 0.3, b + r * 0.3, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#a09c92' : leaf[0]; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#c4c0b4' : leaf[1]; x.beginPath(); x.arc(a - r * 0.2, b - r * 0.2, r * 0.6, 0, 7); x.fill() }
}
