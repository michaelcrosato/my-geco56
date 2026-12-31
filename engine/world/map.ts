// The world from above, painted once for maps; or a picture that the game brings.
import { Vector3 } from 'three'
import { fail, warn } from '../core/errors'
import type { Game } from '../game'
import { effect } from '../render/passes'
import type { World } from './world'

export interface WorldMap {
  /** The picture: x runs to the right, z runs down. */ image: HTMLCanvasElement; canvas: HTMLCanvasElement
  /** Corner with the smallest x and z, and the size, in metres. */ x: number; z: number; w: number; h: number
  /** [minX, minZ, maxX, maxZ]. */ bounds: [number, number, number, number]
  /** @internal How often its picture has come from the graphics card. */ turn: number; /** @internal The colour beyond its edge: the sea. */ rim?: string
  /** @internal Of a large land: draws it as fine as that shows, with cx, cz in the middle, k pixels for a metre, as far as reach metres; open: metres to the sides and to top and bottom of a map that lies open. */ draw?(x: CanvasRenderingContext2D, cx: number, cz: number, k: number, reach: number, open?: [number, number]): void
}
/** A map of the game's own, for g.worldMap and g.hud.minimap: { image: 'island', area: [-200, -200, 200, 200] }. */
export interface MapImage {
  /** The picture: the name of one in assets/, a canvas, an image or a data: address. North is up: smaller z at its top, larger x on the right. A canvas may be drawn on at any time. */
  image: string | HTMLCanvasElement | HTMLImageElement | ImageBitmap
  /** What part of the world it shows, in metres: [minX, minZ, maxX, maxZ]. */
  area: [number, number, number, number]
}
/** @internal [minX, minZ, maxX, maxZ], or it says what is wrong. */
export function areaOf(a: unknown, where: string): [number, number, number, number] {
  if (!Array.isArray(a) || a.length !== 4 || !a.every((v) => Number.isFinite(v))) fail(`${where}: ${a === undefined ? 'what part of the world does the picture show?' : `area is ${JSON.stringify(a)}.`}`, 'Give its corners in metres, area: [minX, minZ, maxX, maxZ]. For a picture of a place that is 400 m wide with the origin in its middle: [-200, -200, 200, 200].')
  if (!(a[2] > a[0] && a[3] > a[1])) fail(`${where}: area [${a.join(', ')}] has no size.`, `The smaller corner comes first: [${Math.min(a[0], a[2])}, ${Math.min(a[1], a[3])}, ${Math.max(a[0], a[2])}, ${Math.max(a[1], a[3])}], as [minX, minZ, maxX, maxZ].`); return a as [number, number, number, number]
}
/** @internal A picture of the game's own as a map. */
export function ownMap(g: Game, o: MapImage | WorldMap, where: string): WorldMap {
  const l = o as Partial<WorldMap & MapImage>, EXAMPLE = "For example { image: 'island', area: [-200, -200, 200, 200] } for assets/island.png, or a canvas you have drawn on."; if (!o || typeof o !== 'object' || !l.image) fail(`${where} takes a picture and what it shows.`, EXAMPLE)
  const area = areaOf(l.area ?? (Number.isFinite(l.w) ? [l.x, l.z, l.x! + l.w!, l.z! + l.h!] : undefined), where), [x, z, a, b] = area, of = l.image as MapImage['image'], canvas = of instanceof HTMLCanvasElement ? of : document.createElement('canvas'), map: WorldMap = { image: canvas, canvas, x, z, w: a - x, h: b - z, bounds: area, turn: 0 }
  const stretched = () => { const p = canvas.width / canvas.height, q = map.w / map.h; if (Math.abs(p / q - 1) > 0.03) warn(`${where}: the picture is ${canvas.width} × ${canvas.height} pixels, but its area ${map.w} × ${map.h} m: it is stretched.`, 'Give the area the same proportions as the picture.') }, put = (p: HTMLImageElement | ImageBitmap) => { const k = Math.min(1, 4096 / Math.max(p.width, p.height)); canvas.width = Math.round(p.width * k); canvas.height = Math.round(p.height * k); canvas.getContext('2d')!.drawImage(p, 0, 0, canvas.width, canvas.height); map.turn++; stretched() }
  if (of === canvas) stretched(); else if (typeof of === 'string' && !/^(data|blob):/.test(of)) g.assets.expect(g.assets.paint(of, canvas, 4096, where).then(() => { map.turn++; stretched() }))
  else if (typeof of !== 'string' && !(of instanceof HTMLImageElement || of instanceof ImageBitmap)) fail(`${where}: image is ${typeof of === 'object' ? of && (of as object).constructor.name : typeof of}.`, EXAMPLE)
  else if (of instanceof ImageBitmap) put(of); else { const p = typeof of === 'string' ? Object.assign(new Image(), { src: of }) : of; g.assets.expect(p.decode().then(() => put(p), () => warn(`${where}: the picture cannot be read.`, EXAMPLE))) } return map
}
const MAP = /* wgsl */`#include grid
fn paint(uv0: vec2f, px: vec2f) -> vec4f {
  let xz = (uv0 * 2.0 - 1.0) * m.uHalf; let uv = gridUv(xz); let y = groundY(xz); var c = textureSample(tColor, tColorS, uv).rgb * (clamp(0.72 + dot(groundN(xz), normalize(vec3f(-0.6, 0.55, -0.6))) * 0.62, 0.3, 1.5) * 1.5);
  if (y < m.uLow) { c = mix(mix(m.uShallow, c, 0.25), m.uDeep, smoothstep(0.0, 3.0, m.uLow - y) * 0.8) * 0.9; } c += smoothstep(0.25, 0.0, abs(y - m.uLow)) * 0.12; return vec4f(pow(clamp(c, vec3f(0), vec3f(1)), vec3f(1.0 / 2.2)), 1);
}`
/** @internal The canvas is there at once, and the picture on it as soon as the graphics card has handed it over: a moment later. was: a map to paint anew. */
export function mapImage(w: World, was?: WorldMap): WorldMap {
  const N = 512, { pipeline, gpu } = w.g.render, half = w.size / 2, sea = (w.sea?.material as any)?.uniforms, u = <T>(value: T) => ({ value }), canvas = was?.canvas ?? document.createElement('canvas'), t = gpu.pictures.sheet('map', N, N, 'rgba8unorm')
  const fx = effect('map', MAP, { ...w.ground.uniforms, uHalf: u(half), uLow: u(w.level !== null && w.def.water !== 'ice' ? w.level : -1e4), uShallow: sea?.uShallow ?? u(new Vector3()), uDeep: sea?.uDeep ?? u(new Vector3()) }); pipeline.paint(fx, t); fx.dispose(); if (!was) canvas.width = canvas.height = N
  const map: WorldMap = { image: canvas, canvas, x: -half, z: -half, w: w.size, h: w.size, bounds: [-half, -half, half, half], turn: was?.turn ?? 0 }
  w.g.assets.expect(gpu.pictures.read(t.tex).then((px) => { t.dispose(); canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), N, N), 0, 0); if (w.level !== null && [-half, half].every((a) => [-half, half].every((b) => w.height(a, b) < w.level!))) map.rim = `rgb(${px.slice(0, 3).join()})`; mark(w, canvas); map.turn++ }, () => t.dispose() /* the card was lost: the next who asks gets another */))
  return map
}
/** @internal Draws a map with cx, cz in the middle, k pixels for a metre, as far as reach metres. */
export function drawMap(x: CanvasRenderingContext2D, m: WorldMap, cx: number, cz: number, k: number, reach: number, /** It is looked at, and little else goes on, so finer sheets may take their time: metres that it shows to both sides, and to top and bottom. */ open?: [number, number]) { if (m.draw) m.draw(x, cx, cz, k, reach, open); else x.drawImage(m.image, (m.x - cx) * k, (m.z - cz) * k, m.w * k, m.h * k) }
/** Water that lies above the lake or the sea, trees and rocks. */
function mark(w: World, canvas: HTMLCanvasElement) {
  const N = canvas.width, half = w.size / 2, k = N / w.size, x = canvas.getContext('2d')!
  for (const q of w.g.water.all) if (q !== w.sea && q.alive) {
    const b = q.bounds, s = 2; x.fillStyle = q.tint; for (let j = Math.max(0, Math.floor((b[1] + half) * k)); j < Math.min(N, (b[3] + half) * k); j += s) for (let i = Math.max(0, Math.floor((b[0] + half) * k)); i < Math.min(N, (b[2] + half) * k); i += s) { const a = (i + 1) / k - half, d = (j + 1) / k - half; if (q.covers(a, d) && q.height(a, d) > w.height(a, d)) x.fillRect(i, j, s, s) }
  }
  for (const p of w.laid) { x.save(); x.translate((p.x + half) * k, (p.z + half) * k); x.rotate(-p.rot); x.fillStyle = p.color; x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.2; x.beginPath(); if (p.half) x.rect(-p.half[0] * k, -p.half[1] * k, p.half[0] * 2 * k, p.half[1] * 2 * k); else x.arc(0, 0, p.r * k, 0, 7); x.fill(); x.stroke(); x.restore() }
  const leaf = w.def.leaf ?? ['#2c4a24', '#5f8a3c']
  for (const p of w.plants.taken) if (p.item && p.r > 0.9 && Math.abs(p.x) < half && Math.abs(p.z) < half) { const a = (p.x + half) * k, b = (p.z + half) * k, r = Math.max(1.6, p.r * k * 0.85); x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.arc(a + r * 0.3, b + r * 0.3, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#a09c92' : leaf[0]; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.fillStyle = p.rock ? '#c4c0b4' : leaf[1]; x.beginPath(); x.arc(a - r * 0.2, b - r * 0.2, r * 0.6, 0, 7); x.fill() }
}
