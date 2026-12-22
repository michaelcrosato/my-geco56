// Models with plain colours instead of textures all share one tiny texture that holds every colour (5 bits per channel),
// in four finishes. So every such model is drawn with the same material, whatever its colours.
import sharp from 'sharp'

export const FINISH = { matte: 0, satin: 1, metal: 2, glow: 3 }
const W = 256, H = 512, ORM = [[255, 215, 0], [255, 110, 0], [255, 84, 225], [255, 150, 0]]
const srgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
/** Where in the texture a colour lives. Colour as in glTF: linear, 0..1. */
export function flatUv([r, g, b], finish = 'matte') {
  const q = (v) => Math.round(Math.min(1, Math.max(0, srgb(v))) * 31), i = (q(r) << 10) | (q(g) << 5) | q(b)
  return [((i & 255) + 0.5) / W, ((i >> 8) + FINISH[finish] * 128 + 0.5) / H]
}
export const hex = (s) => { const n = parseInt(s.replace('#', ''), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return [f(n >> 16), f((n >> 8) & 255), f(n & 255)] }

/** Makes the three textures. */
export async function flatTextures(tex) {
  const image = (fn) => { const d = Buffer.alloc(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((y & 127) << 8) | x, c = fn([i >> 10, (i >> 5) & 31, i & 31].map((v) => Math.round(v / 31 * 255)), y >> 7); d.set(c, (y * W + x) * 3) } return sharp(d, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer() }
  const o = { size: H, exact: true }
  return { map: await tex.color('palette', await image((c) => c), o), orm: await tex.exactLinear('palette_orm', await image((_, f) => ORM[f])), glow: await tex.color('palette_glow', await image((c, f) => f === 3 ? c : [0, 0, 0]), o) }
}
/** The one material they all use. */
export const flatMaterial = { pbrMetallicRoughness: { metallicFactor: 1, roughnessFactor: 1 }, emissiveFactor: [1, 1, 1], extensions: { KHR_materials_emissive_strength: { emissiveStrength: 2.4 } }, extras: { map: 'flat/palette', ormMap: 'flat/palette_orm', emissiveMap: 'flat/palette_glow' } }
