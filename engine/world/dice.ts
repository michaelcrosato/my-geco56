// Chance for shaders, read from a table: four numbers for every whole place. A look into it costs a tenth of working them out, and a board asks dozens of times for every pixel.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { Rng } from '../core/math'
import { part } from '../gpu/wgsl'

const N = 256
let table: DataTexture | undefined
/** For shaders that #include dice: { tDice: { value: dice() } }. */
export function dice(): DataTexture {
  if (table) return table; const r = new Rng('dice'), t = table = new DataTexture(Uint8Array.from({ length: N * N * 4 }, () => r.next() * 256), N, N); t.name = 'dice'
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}
part('dice', /* wgsl */`
/// Four numbers for a whole place, 0..1. They repeat after ${N}.
fn dice(at: vec2f) -> vec4f { return textureLoad(tDice, vec2i(at) & vec2i(${N - 1}), 0); }
/// Soft hills between those numbers: four landscapes at once.
fn hills(p: vec2f) -> vec4f { let i = floor(p); let f = p - i; return textureSample(tDice, tDiceS, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${N}.0); }
/// Stones strewn over a grid: how far to the middle of the nearest, how much further to that of the second, and two numbers of the nearest.
fn strewn(p: vec2f) -> vec4f {
  let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; var own = vec2f(0);
  for (var k = 0; k < 9; k++) { let o = vec2f(f32(k % 3), f32(k / 3)) - 1.0; let r = dice(i + o); let q = o + 0.15 + 0.7 * r.xy - f; let d = dot(q, q); if (d < a) { b = a; a = d; own = r.zw; } else { b = min(b, d); } }
  return vec4f(sqrt(a), sqrt(b) - sqrt(a), own);
}
/// A step no wider than a pixel: edges stay crisp however near one looks.
fn crisp(from0: f32, to0: f32, x: f32) -> f32 { let w = fwidth(x); return smoothstep(from0 - w, to0 + w, x); }
`)
