// Paints the paper that g.read shows: one sheet, as large as it is needed and never repeated, with fibres, folds, stains and yellowed edges as if it had been scanned.
import { canvas } from '../core/canvas'
import { clamp, noise2, Rng } from '../core/math'

export type PaperLook = 'letter' | 'note' | 'report' | 'photo' | 'newspaper'
/** Colour, how much it is mottled, how yellow its edges are, folds down and across (parts of its size). */
const KINDS: Record<PaperLook, { base: [number, number, number]; mottle: number; edge: number; down: number[]; across: number[]; rough: number }> = {
  letter: { base: [231, 221, 196], mottle: 0.2, edge: 0.5, down: [], across: [0.335, 0.668], rough: 1.1 }, note: { base: [236, 229, 206], mottle: 0.14, edge: 0.36, down: [0.52], across: [0.47], rough: 1.6 },
  report: { base: [226, 220, 203], mottle: 0.16, edge: 0.42, down: [], across: [0.5], rough: 0.7 }, photo: { base: [240, 236, 224], mottle: 0.07, edge: 0.22, down: [], across: [], rough: 0.4 }, newspaper: { base: [211, 203, 180], mottle: 0.2, edge: 0.6, down: [0.5], across: [0.51], rough: 2.2 },
}
export interface SheetMarks { stained?: boolean; stamp?: string; /** CSS family of the stamp. */ font?: string; /** Height of a line of text in px. */ line?: number }

/** Light that differs from point to point, up to so much of 255: made once, for all sheets. */
const GRAIN = 60; let grains: HTMLCanvasElement | undefined
function grain() {
  if (grains) return grains; const [c, x] = canvas(512, 512), G = x.createImageData(512, 512), d = G.data; let r = 77
  for (let i = 0; i < d.length; i += 4) { r = (Math.imul(r, 1664525) + 1013904223) | 0; d[i] = d[i + 1] = 222; d[i + 2] = 255; d[i + 3] = (r >>> 16) / 65536 * GRAIN } x.putImageData(G, 0, 0); return grains = c
}

/** Fills the canvas with a sheet w by h px. seed: the same words lie on the same paper. */
export function paintSheet(c: HTMLCanvasElement, look: PaperLook, w: number, h: number, seed: string, o: SheetMarks = {}) {
  const K = KINDS[look], rng = new Rng(seed), s = Math.min(1.5, globalThis.devicePixelRatio || 1, Math.sqrt(1.6e6 / (w * h))), W = c.width = Math.max(8, Math.round(w * s)), H = c.height = Math.max(8, Math.round(h * s)), x = c.getContext('2d')! /* the card paints it: nobody reads it back */, n0 = Math.floor(rng.next() * 900), u = Math.min(W, 900 * s) / 620
  // What time did to it, coarse and then drawn large: clouds, the tide line of old damp, yellow edges.
  const k = Math.max(6, Math.round(6 * u)), sw = Math.ceil(W / k), sh = Math.ceil(H / k), [low, lx] = canvas(sw, sh), D = lx.createImageData(sw, sh), f = k / (150 * u), wet = look === 'photo' ? 9 : 0.2 + rng.next() * 0.16
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const a = noise2(i * f, j * f, n0) * 0.6 + noise2(i * f * 2.3, j * f * 2.3, n0 + 1) * 0.28 + noise2(i * f * 6.1, j * f * 6.1, n0 + 2) * 0.14, t = noise2(i * f * 0.42 + 9, j * f * 0.42, n0 + 3) + a * 0.12, fine = noise2(i * f * 11, j * f * 11, n0 + 4)
    const e = Math.min(i, sw - 1 - i, j, sh - 1 - j) * k / u, edge = Math.exp(-e / (15 + a * 10)) * K.edge + Math.exp(-e / 90) * K.edge * 0.28, tide = t > wet ? 0.07 + 0.34 * Math.exp(-(((t - wet) * 60) ** 1.0)) : 0, dark = clamp(K.mottle * (0.5 + a * 0.9 + fine * 0.18) + edge * (0.8 + fine * 0.4) + tide * 0.55, 0, 0.8), q = (j * sw + i) * 4
    D.data[q] = 126 - edge * 40; D.data[q + 1] = 88 - edge * 40; D.data[q + 2] = 40 - edge * 24; D.data[q + 3] = dark * 255 * 0.72
  }
  lx.putImageData(D, 0, 0); x.fillStyle = `rgb(${K.base})`; x.fillRect(0, 0, W, H); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(low, 0, 0, W, H)
  const lit = x.createLinearGradient(0, 0, W * 0.7, H); lit.addColorStop(0, 'rgba(255,250,235,.2)'); lit.addColorStop(0.55, 'rgba(255,250,235,0)'); lit.addColorStop(1, 'rgba(60,40,15,.14)'); x.fillStyle = lit; x.fillRect(0, 0, W, H)
  // Specks of rust and mould.
  for (let i = look === 'photo' ? 3 : 12 + rng.next() * 14; i > 0; i--) { x.fillStyle = `rgba(112,70,28,${0.1 + rng.next() * 0.22})`; x.beginPath(); x.ellipse(rng.next() * W, rng.next() * H, (0.6 + rng.next() ** 3 * 4) * u, (0.6 + rng.next() ** 3 * 3) * u, rng.next() * 3, 0, 7); x.fill() }
  // Folds: one side catches the light, the other lies in shade, and along the crease the surface has come off.
  const fold = (at: number, down: boolean) => {
    const L = down ? H : W, p = Math.round((down ? W : H) * at + (rng.next() - 0.5) * 8 * u), R = 34 * u, g = down ? x.createLinearGradient(p - R, 0, p + R, 0) : x.createLinearGradient(0, p - R, 0, p + R), deep = rng.next() < 0.5 ? 1 : -1; const A = deep > 0 ? 'rgba(255,252,240,' : 'rgba(58,38,14,', B = deep > 0 ? 'rgba(58,38,14,' : 'rgba(255,252,240,'
    g.addColorStop(0, A + '0)'); g.addColorStop(0.49, A + '.3)'); g.addColorStop(0.51, B + '.26)'); g.addColorStop(1, B + '0)'); x.fillStyle = g; down ? x.fillRect(p - R, 0, R * 2, H) : x.fillRect(0, p - R, W, R * 2)
    for (const [color, wide, off] of [['rgba(70,46,20,.42)', 1, 0.7], ['rgba(255,253,244,.62)', 1.1, -0.5]] as const) { x.strokeStyle = color; x.lineWidth = wide * u; x.beginPath(); for (let i = 0; i <= L; i += 7 * u) { const q = p + off * u + noise2(i / (26 * u), at * 50, n0) * 1.5 * u; if (noise2(i / (19 * u), 3, n0 + 5) > -0.36) down ? x.lineTo(q, i) : x.lineTo(i, q); else down ? x.moveTo(q, i) : x.moveTo(i, q) } x.stroke() }
  }
  for (const a of K.across) if (h > 260 || K.across.length < 2) fold(a, false); for (const a of K.down) fold(a, true)
  if (look === 'letter' || look === 'photo') { const d = (60 + rng.next() * 40) * u; x.strokeStyle = 'rgba(80,54,24,.3)'; x.lineWidth = u; x.beginPath(); x.moveTo(W - d, 0); x.lineTo(W, d * 0.8); x.stroke(); x.strokeStyle = 'rgba(255,253,244,.5)'; x.beginPath(); x.moveTo(W - d - 1.5 * u, 0); x.lineTo(W, d * 0.8 + 1.5 * u); x.stroke() }
  if (look === 'report') for (const y of [0.5 - 66 * u / H, 0.5 + 66 * u / H]) { x.fillStyle = 'rgba(24,18,12,.86)'; x.beginPath(); x.arc(24 * u, y * H, 6.5 * u, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,252,240,.5)'; x.lineWidth = u; x.beginPath(); x.arc(24 * u, y * H, 7.2 * u, 0.2, 2.6); x.stroke() }
  if (o.stained) blood(x, W, H, u, rng, n0); if (o.stamp) stamp(x, o.stamp, W, H, u, o.font ?? 'monospace', n0, rng)
  // Grain, laid over it (to read a sheet back and change every point of it takes longer than all the rest), and fibres.
  const coarse = look === 'newspaper' ? 15 : 9, over = x.createPattern(grain(), 'repeat')!; x.fillStyle = `rgba(0,0,0,${coarse / 2 / 222})`; x.fillRect(0, 0, W, H); x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = coarse / GRAIN; x.translate(-Math.floor(rng.next() * 512), -Math.floor(rng.next() * 512)); x.fillStyle = over; x.fillRect(0, 0, W + 512, H + 512); x.restore(); x.lineCap = 'round'; for (let i = W * H / 5200; i > 0; i--) { const a = rng.next() * 6.3, l = (3 + rng.next() * 9) * u, px = rng.next() * W, py = rng.next() * H; x.strokeStyle = rng.next() < 0.5 ? 'rgba(84,60,30,.13)' : 'rgba(255,253,244,.2)'; x.lineWidth = 0.7 * u; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + 2 * u, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke() }
  // The edge is not cut with a ruler.
  x.globalCompositeOperation = 'destination-in'; x.beginPath(); const rough = K.rough * u, step = 5 * u, wob = (i: number, side: number) => rough * (1 + noise2(i / (34 * u), side * 9, n0 + 7) * 0.9 + noise2(i / (6 * u), side * 9, n0 + 8) * 0.8)
  for (let i = 0; i <= W; i += step) x.lineTo(i, wob(i, 1)); for (let i = 0; i <= H; i += step) x.lineTo(W - wob(i, 2), i); for (let i = W; i >= 0; i -= step) x.lineTo(i, H - wob(i, 3)); for (let i = H; i >= 0; i -= step) x.lineTo(wob(i, 4), i); x.closePath(); x.fillStyle = '#000'; x.fill(); x.globalCompositeOperation = 'source-over'
}
/** Dried blood: a pool with a dark rim, drops thrown from it, a smear. It lies low on the sheet, clear of most words. */
function blood(x: CanvasRenderingContext2D, W: number, H: number, u: number, rng: Rng, n0: number) {
  x.save(); x.globalCompositeOperation = 'multiply'; const cx = W * (0.8 + rng.next() * 0.1), cy = H - Math.min(H * 0.2, 70 * u), R = Math.min(W, H) * 0.13
  const blob = (px: number, py: number, r: number, a: number, wild: number) => { x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60 * 6.2832, q = r * (1 + wild * noise2(Math.cos(t) * 1.7 + px, Math.sin(t) * 1.7 + py, n0 + 20)); x.lineTo(px + Math.cos(t) * q * 1.15, py + Math.sin(t) * q) } x.closePath(); const g = x.createRadialGradient(px, py, r * 0.2, px, py, r * 1.35); g.addColorStop(0, `rgba(138,34,22,${a * 0.8})`); g.addColorStop(0.72, `rgba(112,20,14,${a})`); g.addColorStop(1, `rgba(74,10,8,${a})`); x.fillStyle = g; x.fill(); x.strokeStyle = `rgba(60,6,6,${a * 0.55})`; x.lineWidth = 1.2 * u; x.stroke() }
  blob(cx, cy, R, 0.8, 0.55); for (let i = 0; i < 16; i++) { const t = 2.4 + rng.next() * 2.6, d = R * (1.35 + rng.next() * 2.4); blob(cx + Math.cos(t) * d, cy + Math.sin(t) * d * 0.8, R * (0.02 + rng.next() ** 2 * 0.11), 0.75, 0.25) }
  x.restore()
}
/** Ink from a rubber stamp: pressed unevenly, a little askew, over the lower left corner. */
function stamp(x: CanvasRenderingContext2D, text: string, W: number, H: number, u: number, font: string, n0: number, rng: Rng) {
  const px = Math.min(30 * u, W * 0.8 / Math.max(4, text.length) * 1.45), [c, t] = canvas(1, 1); t.font = `400 ${px}px ${font}`; const w = t.measureText(text).width + px * 1.1, h = px * 1.75; c.width = Math.ceil(w); c.height = Math.ceil(h); t.font = `400 ${px}px ${font}`; t.fillStyle = t.strokeStyle = '#9c1f16'; t.lineWidth = px * 0.11; t.strokeRect(px * 0.12, px * 0.12, w - px * 0.24, h - px * 0.24); t.lineWidth = px * 0.035; t.strokeRect(px * 0.27, px * 0.27, w - px * 0.54, h - px * 0.54); t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText(text, w / 2, h * 0.54); t.lineWidth = px * 0.03; t.strokeText(text, w / 2, h * 0.54)
  const G = t.getImageData(0, 0, c.width, c.height), d = G.data; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const q = (j * c.width + i) * 4 + 3; if (d[q]) d[q] *= clamp(0.86 + noise2(i / (px * 0.9), j / (px * 0.9), n0 + 30) * 0.6 + noise2(i / (px * 0.09), j / (px * 0.09), n0 + 31) * 0.5, 0.08, 1) } t.putImageData(G, 0, 0)
  x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.82; x.translate(W * 0.09 + w * 0.5, H - 46 * u - h * 0.4); x.rotate(-0.07 - rng.next() * 0.05); x.drawImage(c, -w / 2, -h / 2); x.restore()
}
