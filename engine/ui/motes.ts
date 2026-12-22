// Small things drifting over the title: embers, petals, rain. One 2D canvas at low resolution, only while the title is up.
import { fxRng } from '../core/math'
export interface Motes { kind: 'dust' | 'fireflies' | 'embers' | 'bubbles' | 'sparks' | 'ash' | 'rain' | 'petals' | 'stars'; color: string[]; n: number }
interface Mote { x: number; y: number; z: number; a: number; s: number; c: string }
export class MoteField {
  readonly el = document.createElement('canvas'); private list: Mote[] = []; private t = 0; private c = this.el.getContext('2d')!
  constructor(readonly m: Motes) { this.el.className = 'ui-motes'; const r = () => fxRng.next(); for (let i = 0; i < m.n; i++) this.list.push({ x: r(), y: r(), z: 0.35 + r() * 0.65, a: r() * 6.28, s: r(), c: m.color[i % m.color.length] }) }
  frame(dt: number, w: number, h: number, u: number) {
    const { el, c, m } = this; if (el.width !== Math.round(w) || el.height !== Math.round(h)) { el.width = Math.round(w); el.height = Math.round(h) }
    this.t += dt; const t = this.t; c.clearRect(0, 0, w, h)
    const speed: Record<Motes['kind'], [number, number]> = { dust: [0.012, -0.004], fireflies: [0.006, -0.006], embers: [0.015, -0.085], bubbles: [0.004, -0.06], sparks: [0.01, -0.05], ash: [0.02, 0.035], rain: [-0.1, 1.5], petals: [0.05, 0.05], stars: [-0.02, 0] }
    const [vx, vy] = speed[m.kind]
    for (const p of this.list) {
      p.x += (vx * p.z + Math.sin(t * 0.7 + p.a) * 0.006) * dt; p.y += vy * p.z * dt
      if (p.y < -0.05) p.y += 1.1; else if (p.y > 1.05) p.y -= 1.1; if (p.x < -0.05) p.x += 1.1; else if (p.x > 1.05) p.x -= 1.1
      const x = p.x * w, y = p.y * h, tw = 0.5 + 0.5 * Math.sin(t * (1 + p.s * 2) + p.a), z = p.z * u; c.fillStyle = c.strokeStyle = p.c
      if (m.kind === 'rain') { c.globalAlpha = 0.16 * p.z; c.lineWidth = 1.1 * z; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2.6 * z, y - 34 * z); c.stroke(); continue }
      if (m.kind === 'stars') { c.globalAlpha = tw > 0.45 ? 0.9 : 0.25; const s = Math.round((p.s > 0.7 ? 4 : 2) * u); c.fillRect(Math.round(x / s) * s, Math.round(y / s) * s, s, s); continue }
      if (m.kind === 'bubbles') { const r = (7 + p.s * 22) * z; c.globalAlpha = 0.3; c.lineWidth = 1.6 * u; c.beginPath(); c.arc(x, y, r, 0, 6.29); c.stroke(); c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 0.6; c.beginPath(); c.arc(x - r * 0.38, y - r * 0.4, r * 0.17, 0, 6.29); c.fill(); continue }
      if (m.kind === 'petals') { c.globalAlpha = 0.8 * p.z; c.save(); c.translate(x, y); c.rotate(t * (0.4 + p.s) + p.a); c.scale(1, 0.35 + 0.5 * tw); c.beginPath(); c.ellipse(0, 0, 7 * z, 4.2 * z, 0, 0, 6.29); c.fill(); c.restore(); continue }
      if (m.kind === 'ash') { c.globalAlpha = 0.45 * p.z; c.fillRect(x, y, (1.4 + p.s * 2) * z, (1 + p.s * 2) * z); continue }
      const glow = m.kind !== 'dust', r = (glow ? 1.5 + p.s * 1.8 : 1.2 + p.s * 1.6) * z, a = (m.kind === 'dust' ? 0.34 : 0.95) * (0.3 + 0.7 * tw) * (m.kind === 'embers' ? Math.min(1, p.y * 1.6) : 1)
      if (glow) { c.globalAlpha = a * 0.2; c.beginPath(); c.arc(x, y, r * 4, 0, 6.29); c.fill() }
      c.globalAlpha = a; c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill()
    }
    c.globalAlpha = 1
  }
}
/** Paper, sparks or squares falling after a win. */
export class Confetti {
  readonly el = document.createElement('canvas'); private c = this.el.getContext('2d')!; private bits: { x: number; y: number; vx: number; vy: number; a: number; w: number; s: number; c: string }[] = []; private t = 0
  constructor(colors: string[], readonly hard = false, n = 130) {
    this.el.className = 'ui-burst'; const r = () => fxRng.next()
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; this.bits.push({ x: 0.5 - side * 0.52, y: 0.72 + r() * 0.1, vx: side * (0.25 + r() * 0.75), vy: -(0.75 + r() * 0.85), a: r() * 6.28, w: (r() - 0.5) * 14, s: 0.5 + r(), c: colors[i % colors.length] }) }
  }
  /** Draws a frame. False when everything has fallen. */
  frame(dt: number, w: number, h: number, u: number): boolean {
    const { el, c } = this; if (el.width !== Math.round(w) || el.height !== Math.round(h)) { el.width = Math.round(w); el.height = Math.round(h) }
    this.t += dt; c.clearRect(0, 0, w, h); let left = false
    for (const b of this.bits) {
      b.vx *= Math.exp(-1.3 * dt); b.vy = Math.min(0.22 + b.s * 0.12, b.vy + 1.5 * dt); b.x += (b.vx + Math.sin(this.t * 3 + b.a) * 0.03) * dt; b.y += b.vy * dt; b.a += b.w * dt
      if (b.y > 1.05) continue
      left = true; c.fillStyle = b.c; c.globalAlpha = Math.min(1, (1.05 - b.y) * 5); const s = 9 * u * b.s
      if (this.hard) { c.fillRect(Math.round(b.x * w / 4) * 4, Math.round(b.y * h / 4) * 4, Math.ceil(s / 4) * 4, Math.ceil(s / 4) * 4); continue }
      c.save(); c.translate(b.x * w, b.y * h); c.rotate(b.a); c.scale(1, Math.cos(b.a * 1.7)); c.fillRect(-s / 2, -s * 0.32, s, s * 0.64); c.restore()
    }
    c.globalAlpha = 1; return left && this.t < 9
  }
}
