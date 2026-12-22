// Splashes: jets of water made of many balls thrown up or outwards, melted together, thin where they face the eye and bright at the rim.
// Grey, so they take the colour of water, blood, slime or lava.
import { blur, clamp, smooth } from './img.mjs'
import { rng } from './noise.mjs'

/** A ball: where it starts, how it flies, how large it is, when it leaves and how long it lasts. */
const fly = (b, t, g, drag) => { const u = t - b.at; if (u < 0) return null; const k = drag ? (1 - Math.exp(-drag * u)) / drag : u; return [b.x + b.vx * k, b.y + b.vy * k - 0.5 * g * u * u, b.z + b.vz * k, u] }
const SCENES = {
  // A crown of jets with a thin wall between them, then drops.
  crown(R) {
    const B = [], jet = (a, tilt, v, n, thick) => { for (let j = 0; j < n; j++) { const s = v * (1 - j * 0.058), wob = 0.02 * j; B.push({ x: Math.cos(a) * 0.17, z: Math.sin(a) * 0.17, y: 0, vx: Math.cos(a) * Math.sin(tilt) * s + (R() - 0.5) * wob, vz: Math.sin(a) * Math.sin(tilt) * s, vy: Math.cos(tilt) * s, r: thick * (0.42 + 0.075 * j) * (j ? 1 : 1.35), at: j * 0.011 }) } }
    for (let k = 0; k < 15; k++) jet(k / 15 * 6.2832 + (R() - 0.5) * 0.3, 0.42 + (R() - 0.5) * 0.3, 2.65 * (0.78 + 0.42 * R()), 10, 0.062 * (0.8 + 0.4 * R()))
    for (let k = 0; k < 150; k++) { const a = R() * 6.2832, v = 1.05 + R() * 0.85; B.push({ x: Math.cos(a) * 0.18, z: Math.sin(a) * 0.18, y: 0, vx: Math.cos(a) * 0.42 * v, vz: Math.sin(a) * 0.42 * v, vy: 0.92 * v, r: 0.052 * (0.7 + 0.5 * R()), at: R() * 0.07 }) }
    for (let k = 0; k < 80; k++) { const a = R() * 6.2832, v = 1.9 + R() * 1.5, q = 0.15 + R() * 0.65; B.push({ x: Math.cos(a) * 0.12, z: Math.sin(a) * 0.12, y: 0, vx: Math.cos(a) * Math.sin(q) * v, vz: Math.sin(a) * Math.sin(q) * v, vy: Math.cos(q) * v, r: 0.01 + 0.02 * R() ** 2, at: R() * 0.05 }) }
    return { B, g: 4.6, drag: 0, tilt: 0.2, pool: true, thick: 0.58 }
  },
  // A column thrown up by something heavy, with a skirt at its foot.
  column(R) {
    const B = []; for (let k = 0; k < 190; k++) { const a = R() * 6.2832, q = R() ** 1.5, v = 4.05 * (1 - 0.75 * q) * (0.72 + 0.34 * R()); B.push({ x: Math.cos(a) * q * 0.16, z: Math.sin(a) * q * 0.16, y: 0, vx: Math.cos(a) * (0.05 + 0.42 * q) * 1.0, vz: Math.sin(a) * (0.05 + 0.42 * q) * 1.0, vy: v, r: 0.07 * (0.55 + 0.6 * R()) * (1.1 - 0.4 * q), at: R() * 0.16 }) }
    for (let k = 0; k < 13; k++) { const a = k / 13 * 6.2832 + R() * 0.3, v = 1.9 * (0.8 + 0.4 * R()); for (let j = 0; j < 8; j++) { const s = v * (1 - j * 0.07); B.push({ x: Math.cos(a) * 0.2, z: Math.sin(a) * 0.2, y: 0, vx: Math.cos(a) * 0.5 * s, vz: Math.sin(a) * 0.5 * s, vy: 0.86 * s, r: 0.05 * (0.45 + 0.08 * j), at: j * 0.012 }) } }
    for (let k = 0; k < 90; k++) { const a = R() * 6.2832, v = 2.4 + R() * 2.0, q = R() * 0.32; B.push({ x: 0, z: 0, y: 0, vx: Math.cos(a) * Math.sin(q) * v, vz: Math.sin(a) * Math.sin(q) * v, vy: Math.cos(q) * v, r: 0.01 + 0.022 * R() ** 2, at: R() * 0.12 }) }
    return { B, g: 5.2, drag: 0, tilt: 0.16, pool: true, thick: 0.62 }
  },
  // Outwards in every direction, as when something wet is hit.
  burst(R) {
    const B = []; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832 + (R() - 0.5) * 0.34, flat = Math.sqrt(1 - (R() * 0.85) ** 2), v = 4.4 * (0.45 + 0.75 * R()) * flat, n = 5 + Math.floor(R() * 7), thick = 0.05 * (0.6 + 0.7 * R()); for (let j = 0; j < n; j++) { const s = v * (1 - j / n * 0.72); B.push({ x: Math.cos(a) * 0.03, y: Math.sin(a) * 0.03, z: 0, vx: Math.cos(a + (R() - 0.5) * 0.05) * s, vy: Math.sin(a + (R() - 0.5) * 0.05) * s, vz: 0, r: thick * (j ? 0.5 + 0.55 * j / n : 0.95), at: 0 }) } }
    for (let k = 0; k < 46; k++) { const a = R() * 6.2832, v = 1.5 * R(); B.push({ x: 0, y: 0, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0, r: 0.085 * (0.6 + 0.6 * R()), at: 0 }) }
    for (let k = 0; k < 70; k++) { const a = R() * 6.2832, v = 1.6 + R() * 3.6; B.push({ x: 0, y: 0, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0, r: 0.009 + 0.024 * R() ** 2, at: R() * 0.03 }) }
    return { B, g: 1.5, drag: 4.2, tilt: 0, thick: 0.88 }
  },
}
export const SPLASHES = {
  splash_crown: { tags: 'splash water crown drop step rain puddle jump', scene: 'crown', frames: 24, across: 6, cell: [192, 160], fps: 26, seconds: 0.86, foot: true, seed: 5, wide: 2.0 },
  splash_column: { tags: 'splash water column spout geyser cannonball dive boulder depth charge', scene: 'column', frames: 24, across: 8, cell: [144, 224], fps: 22, seconds: 1.3, foot: true, seed: 11, wide: 1.36 },
  splash_burst: { tags: 'splash burst blood slime paint hit splatter gore wet impact juice', scene: 'burst', frames: 16, across: 4, cell: [192, 192], fps: 28, seconds: 0.5, seed: 3, wide: 2.05 },
}
export function splashFrames(job) {
  const [w, h] = job.cell, K = 3, W = w * K, H = h * K, s = SCENES[job.scene](rng(job.seed)), k = W / job.wide, base = job.foot ? H - 3 * K : H / 2, up = Math.cos(s.tilt), side = Math.sin(s.tilt), out = []
  for (let f = 0; f < job.frames; f++) {
    const t = 0.02 + (f + 0.3) / job.frames * job.seconds, end = t / job.seconds, F = new Float32Array(W * H), M = new Float32Array(W * H)
    for (const b of s.B) {
      const p = fly(b, t, s.g, s.drag); if (!p || (s.pool && p[1] < -0.06)) continue
      const shrink = 1 - smooth(s.pool ? 0.75 : 0.5, 1.0, end) * 0.6, r = b.r * smooth(0, 0.035, p[3]) * shrink * (s.pool ? smooth(-0.06, 0.03, p[1]) : 1), reach = r * 2.05 * k; if (reach < 0.6) continue
      const X = W / 2 + p[0] * k, Y = base - (p[1] * up - p[2] * side) * k, x0 = Math.max(0, Math.floor(X - reach)), x1 = Math.min(W - 1, Math.ceil(X + reach)), y0 = Math.max(0, Math.floor(Y - reach)), y1 = Math.min(H - 1, Math.ceil(Y + reach))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = (x - X) ** 2 + (y - Y) ** 2, q = 1 - d / (reach * reach), i = y * W + x; if (q > 0) { F[i] += q * q * q; const e = r * r * k * k * 1.7 - d; if (e > 0) M[i] = Math.max(M[i], Math.sqrt(e) + p[2] * k * 0.12) } }
    }
    // The melted balls as a relief, then light on it.
    const iso = 0.36, z = new Float32Array(W * H); for (let i = 0; i < z.length; i++) z[i] = Math.sqrt(clamp((F[i] - iso) / 0.9, 0, 4)) * 4.2 * K / 3 + M[i] * 0.34; const Z = blur(z, W, H, K * 0.6, false), P = [0, 1].map(() => new Float32Array(w * h))
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, cover = smooth(iso - 0.05, iso + 0.05, F[i]); if (cover <= 0) continue
      const nx = Z[y * W + Math.max(0, x - 1)] - Z[y * W + Math.min(W - 1, x + 1)], ny = Z[Math.min(H - 1, y + 1) * W + x] - Z[Math.max(0, y - 1) * W + x], l = 1 / Math.hypot(nx * 0.75, ny * 0.75, 1), a = nx * 0.75 * l, b = ny * 0.75 * l, c = l
      const lit = Math.max(0, a * -0.42 + b * 0.68 + c * 0.6), gloss = Math.max(0, a * -0.3 + b * 0.52 + c * 0.8) ** 42, rim = (1 - c) ** 1.6, back = Math.max(0, -b) * 0.25, A = cover * clamp(s.thick + 0.6 * rim + 0.8 * gloss + 0.25 * lit), g = clamp(0.36 + 0.5 * lit + 0.42 * rim - back + 0.9 * gloss), o = Math.floor(y / K) * w + Math.floor(x / K)
      P[0][o] += g * A / (K * K); P[1][o] += A / (K * K)
    }
    const fade = 1 - 0.75 * smooth(0.7, 1, end); for (const p of P) for (let i = 0; i < p.length; i++) p[i] *= fade; out.push({ rgb: [P[0], P[0], P[0]], a: P[1] })
  }
  return out
}
