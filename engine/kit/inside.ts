// What one sees from inside a hiding place: the dark back of a door with its slats, the underside of a bed, the gaps of a crate. Painted, always in front of everything and always the right way round, whatever the thing itself looks like. For looks only.
import { CanvasTexture, DoubleSide, Euler, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Game } from '../game'
import type { CameraRig } from '../render/camera'
import { clamp, noise2, Rng, wrapAngle } from '../core/math'

export type Inside = 'locker' | 'closet' | 'bed' | 'crate'
type Paint = CanvasRenderingContext2D
const ease = (a: number, b: number, t: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
const _q = new Quaternion(), _p = new Quaternion(), _e = new Euler(), _v = new Vector3(), _w = new Vector3()
/** Seconds that getting in and out take. */
export const INTO = 1.05, OUT = 0.6

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }
/** Streaks along or across, scratches and stains: old wood or worn steel. */
function age(x: Paint, w: number, h: number, wood: boolean, seed: string) {
  const r = new Rng(seed); x.save(); x.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < (wood ? 420 : 260); i++) { const light = r.next() < 0.45; x.strokeStyle = light ? `rgba(255,236,205,${0.012 + r.next() * 0.03})` : `rgba(0,0,0,${0.05 + r.next() * 0.16})`; x.lineWidth = 0.6 + r.next() * (wood ? 2.4 : 1.2); const px = r.next() * w, py = r.next() * h, l = (wood ? 90 : 26) + r.next() * (wood ? 420 : 90); x.beginPath(); if (wood) { x.moveTo(px, py); x.bezierCurveTo(px + r.range(-4, 4), py + l * 0.3, px + r.range(-7, 7), py + l * 0.7, px + r.range(-4, 4), py + l) } else { const a = r.range(-0.5, 0.5); x.moveTo(px, py); x.lineTo(px + Math.sin(a) * l, py + Math.cos(a) * l) } x.stroke() }
  for (let i = 0; i < 16; i++) { const px = r.next() * w, py = r.next() * h, s = 20 + r.next() * 110, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, wood ? 'rgba(0,0,0,.3)' : `rgba(${70 + r.next() * 30},${34 + r.next() * 12},14,.24)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2) }
  x.restore()
}
/** Cuts a soft-edged hole, and lets the light of the room lie on its lower rim. */
function slit(x: Paint, l: number, t: number, w: number, h: number, soft: number, rim: string, lean = 0) {
  x.save(); if (lean) { x.translate(l + w / 2, t + h / 2); x.rotate(lean); x.translate(-l - w / 2, -t - h / 2) }
  x.globalCompositeOperation = 'source-atop'; const g = x.createLinearGradient(0, t + h - 2, 0, t + h + soft * 3.2); g.addColorStop(0, rim); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(l, t + h - 2, w, soft * 3.4)
  x.globalCompositeOperation = 'destination-out'; const e = soft / (h + soft * 2), cut = (a: number, b: number, k: number) => { const f = x.createLinearGradient(0, t - soft, 0, t + h + soft); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(e * 2, `rgba(0,0,0,${k})`); f.addColorStop(1 - e * 2, `rgba(0,0,0,${k})`); f.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = f; x.fillRect(a, t - soft, b, h + soft * 2) }; cut(l, w, 0.5); cut(l + soft * 0.6, w - soft * 1.2, 0.6); cut(l + soft * 1.2, w - soft * 2.4, 1); x.restore()
}
/** The inner side of a door, 0.68 m wide and 0.92 m high around the eye. */
function door(kind: Inside) {
  const W = 1024, H = 1386, [c, x] = canvas(W, H), wood = kind !== 'locker', px = W / 0.68, mid = H * 0.5, r = new Rng(kind)
  const g = x.createLinearGradient(0, 0, 0, H); if (wood) { g.addColorStop(0, '#0c0805'); g.addColorStop(0.5, '#1a110a'); g.addColorStop(1, '#090603') } else { g.addColorStop(0, '#090b0b'); g.addColorStop(0.5, '#151a19'); g.addColorStop(1, '#070909') } x.fillStyle = g; x.fillRect(0, 0, W, H)
  if (kind === 'crate') {
    const rows = [0.16, 0.17, 0.185, 0.175, 0.16, 0.2], gaps = [16, 58, 84, 50, 18]; let y = -20; x.save(); x.rotate(Math.PI / 2); x.translate(0, -W); age(x, H, W, true, kind); age(x, H, W, true, 'planks'); x.restore()
    for (const p of rows) { const h = p * H, g3 = x.createLinearGradient(0, y, 0, y + h); g3.addColorStop(0, 'rgba(0,0,0,.55)'); g3.addColorStop(0.14, `rgba(150,108,66,${0.05 + r.next() * 0.07})`); g3.addColorStop(0.8, 'rgba(0,0,0,.1)'); g3.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g3; x.fillRect(0, y, W, h); y += h }
    y = -20; gaps.forEach((gap, i) => { y += rows[i] * H; slit(x, -30, y - gap / 2, W + 60, gap, 6, 'rgba(206,160,104,.5)', r.range(-0.014, 0.014)) })
    x.globalCompositeOperation = 'source-over'; for (const s of [0.1, 0.9]) { const g2 = x.createLinearGradient(W * s - 62, 0, W * s + 62, 0); g2.addColorStop(0, '#040302'); g2.addColorStop(0.5, '#150d07'); g2.addColorStop(1, '#040302'); x.fillStyle = g2; x.fillRect(W * s - 62, 0, 124, H) }
    return c
  }
  // Pressed ribs or panels round the part one looks through.
  const zone = { l: W * 0.155, r: W * 0.845, t: mid - 0.142 * px, b: mid + 0.122 * px }; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 16; x.strokeRect(zone.l - 34, zone.t - 34, zone.r - zone.l + 68, zone.b - zone.t + 68); x.strokeStyle = wood ? 'rgba(196,150,98,.13)' : 'rgba(170,196,190,.12)'; x.lineWidth = 3; x.strokeRect(zone.l - 24, zone.t - 24, zone.r - zone.l + 48, zone.b - zone.t + 48)
  age(x, W, H, wood, kind); if (!wood) for (const s of [0.045, 0.955]) for (let y = 60; y < H; y += 180) { x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.arc(W * s, y + 3, 11, 0, 7); x.fill(); x.fillStyle = 'rgba(170,186,180,.2)'; x.beginPath(); x.arc(W * s - 2, y - 2, 7, 0, 7); x.fill() }
  const n = wood ? 7 : 6, step = (zone.b - zone.t) / n, rim = wood ? 'rgba(206,160,104,.5)' : 'rgba(176,190,178,.42)', halves = wood ? [[zone.l, W / 2 - 34], [W / 2 + 34, zone.r]] : [[zone.l, zone.r]]
  for (let i = 0; i < n; i++) for (const [a, b] of halves) slit(x, a, zone.t + i * step + step * 0.22, b - a, step * (wood ? 0.5 : 0.53), 5.5, rim, wood ? r.range(-0.006, 0.006) : 0)
  if (wood) slit(x, W / 2 - 4, -30, 8, H + 60, 3, 'rgba(0,0,0,0)')
  return c
}
/** The dark all round, with an opening the door fits into. */
function round(kind: Inside) {
  const [c, x] = canvas(256, 350), col = kind === 'locker' ? '#080a0a' : '#090604'; x.fillStyle = col; x.fillRect(0, 0, 256, 350); x.globalCompositeOperation = 'destination-out'; for (const [d, k] of [[0, 0.4], [1, 0.6], [2, 1]]) { x.fillStyle = `rgba(0,0,0,${k})`; x.fillRect(26 + d, 35 + d, 204 - d * 2, 280 - d * 2) }; return c
}
/** What hangs over the edge of a bed: the rail, the sagging ticking, a torn sheet. */
function hem() {
  const W = 2048, H = 768, [c, x] = canvas(W / 2, H / 2), r = new Rng('hem'); x.scale(0.5, 0.5); const g = x.createLinearGradient(0, 0, 0, H * 0.62); g.addColorStop(0, '#040303'); g.addColorStop(0.6, '#15110d'); g.addColorStop(1, '#2c251d'); x.fillStyle = g
  x.beginPath(); x.moveTo(-20, -20); x.lineTo(-20, 250); for (let i = 0; i <= 64; i++) { const u = i / 64, sheet = u > 0.52 && u < 0.86 ? 96 + 34 * Math.sin(u * 37) : 0; x.lineTo(u * W, 214 + noise2(u * 5, 1.7) * 34 + noise2(u * 31, 4) * 13 + sheet * Math.min(1, Math.min(u - 0.52, 0.86 - u) * 26)) } x.lineTo(W + 20, 250); x.lineTo(W + 20, -20); x.fill()
  for (let i = 0; i < 46; i++) { const u = r.next(); x.strokeStyle = `rgba(24,19,14,${0.5 + r.next() * 0.5})`; x.lineWidth = 1.5 + r.next() * 2; x.beginPath(); x.moveTo(u * W, 220); x.quadraticCurveTo(u * W + r.range(-14, 14), 262, u * W + r.range(-26, 26), 250 + r.next() * 96 + (u > 0.52 && u < 0.86 ? 90 : 0)); x.stroke() }
  x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 120; i++) { const px = r.next() * W; x.strokeStyle = `rgba(${r.next() < 0.5 ? '0,0,0' : '170,146,110'},${0.03 + r.next() * 0.1})`; x.lineWidth = 2 + r.next() * 9; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + r.range(-24, 24), 420); x.stroke() }
  x.globalCompositeOperation = 'source-over'; for (const s of [0.13, 0.9]) { const g2 = x.createLinearGradient(W * s - 34, 0, W * s + 34, 0); g2.addColorStop(0, 'rgba(5,5,5,0)'); g2.addColorStop(0.12, '#050505'); g2.addColorStop(0.4, '#2b2c2b'); g2.addColorStop(0.88, '#050505'); g2.addColorStop(1, 'rgba(5,5,5,0)'); x.fillStyle = g2; x.fillRect(W * s - 34, 0, 68, H + 20) }
  return c
}
/** Springs and wire, seen from below. */
function springs() {
  const S = 1024, [c, x] = canvas(S, S), r = new Rng('springs'); x.fillStyle = '#0c0a08'; x.fillRect(0, 0, S, S); for (let i = 0; i < 60; i++) { const px = r.next() * S, py = r.next() * S, s = 30 + r.next() * 130, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, `rgba(${r.next() < 0.6 ? '52,42,30' : '0,0,0'},.3)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2) }
  for (let k = 0; k < 9; k++) for (let j = 0; j < 9; j++) { const px = (k + 0.5) * S / 9 + r.range(-6, 6), py = (j + 0.5) * S / 9 + r.range(-6, 6); for (const q of [30, 21, 12]) { x.strokeStyle = `rgba(118,112,100,${0.2 + q * 0.008})`; x.lineWidth = 4; x.beginPath(); x.ellipse(px, py, q, q * 0.92, 0.4, 0, 6.1); x.stroke() } x.strokeStyle = 'rgba(104,98,88,.24)'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); x.lineTo(px + S / 9, py); x.moveTo(px, py); x.lineTo(px, py + S / 9); x.stroke() }
  return c
}
/** The walls of a hiding place round one player's eye, and the way in and out. */
export class Shell {
  readonly root = new Group(); private hinge = new Group(); private parts: Mesh[] = []; private black: HTMLElement
  /** Game time of getting in and out. */ readonly since: number; left = -1; private torn = false; private from: { at: Vector3; turn: Quaternion }; private last = { at: new Vector3(), turn: new Quaternion() }; private clunk = false
  constructor(readonly g: Game, readonly kind: Inside, readonly at: Vector3, /** The way one looks out. */ readonly yaw: number, /** The middle of the thing. */ readonly mid: Vector3, readonly rig: CameraRig, from: { at: Vector3; turn: Quaternion }) {
    this.since = g.time; this.from = from; this.root.name = 'inside'; this.root.add(this.hinge); this.root.visible = false
    const sheet = (c: HTMLCanvasElement, w: number, h: number, spread = 1, order = 0) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; const geo = new PlaneGeometry(w * spread, h * spread); if (spread !== 1) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * spread + 0.5, (uv.getY(i) - 0.5) * spread + 0.5) } geo.rotateY(Math.PI); const m = new Mesh(geo, new MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, fog: false })); m.renderOrder = 60 + order; m.frustumCulled = false; this.parts.push(m); return m }
    if (kind === 'bed') { const roof = sheet(springs(), 2.6, 2.6); roof.rotation.x = Math.PI / 2; roof.position.set(0, 0.1, -0.86); const edge = sheet(hem(), 1.5, 0.5625, 1, 1); edge.position.set(0, 0.0, 0.42); const wide = sheet(hem(), 1.5, 0.5625, 1, 1); wide.position.set(1.15, 0, -0.1); wide.rotation.y = -1.25; const other = wide.clone(); other.position.x *= -1; other.rotation.y *= -1; this.root.add(roof, wide, other, edge) }
    else { const wall = sheet(round(kind), 0.8, 1.094, 9), leaf = sheet(door(kind), 0.68, 0.92, 1, 1); wall.position.z = 0.215; this.root.add(wall); const over = kind === 'crate'; this.hinge.position.set(over ? 0 : 0.33, over ? 0.46 : 0, 0.21); leaf.position.set(over ? 0 : -0.33, over ? -0.46 : 0, 0); this.hinge.add(leaf) }
    g.render.pipeline.late.add(this.root); this.black = document.createElement('div'); this.black.style.cssText = 'position:absolute;pointer-events:none;background:#000;opacity:0;z-index:4'; g.root.append(this.black)
  }
  leave(torn: boolean) { if (this.left < 0) { this.left = this.g.time; this.torn = torn } }
  /** Its own door stands in the way of the eye. */ get inner() { return this.g.time - this.since > 0.4 }
  get done() { return this.left >= 0 && this.g.time - this.left > OUT + 0.05 }
  /** Puts the eye of its player where the hiding place wants it. */
  look(hold: number, near: number) {
    const { g, rig, root } = this, eye = rig.three, T = g.time, t = T - this.since, bed = this.kind === 'bed', out = this.left >= 0 ? T - this.left : -1, shown = t > 0.4 && (out < 0 || out < 0.34); root.visible = shown && !rig.inShot; if (rig.inShot) return
    // Breath moves the head; holding it leaves only the pulse. Somebody close by makes it tremble.
    const calm = 1 - hold * 0.86, b = Math.sin(T * 1.75), tremble = (0.0006 + near * 0.0016) * (0.5 + hold), dy = (b * 0.0052 + Math.sin(T * 0.61) * 0.002) * calm + noise2(T * 9, 1) * tremble, dx = Math.sin(T * 0.83) * 0.0034 * calm + noise2(T * 9, 7) * tremble, off = clamp(wrapAngle(rig.yaw - this.yaw), -1, 1)
    root.position.copy(this.at); root.quaternion.setFromEuler(_e.set(0, this.yaw + off * 0.5, 0, 'YXZ'))
    const inside = _v.set(dx + off * 0.045, dy - clamp(rig.pitch, -0.5, 0.5) * 0.03, 0.004 * b * calm).applyQuaternion(root.quaternion).add(this.at), turned = ease(0.42, 0.95, t), late = (1 - turned) * (bed ? 0.35 : 0.8)
    const look = _q.setFromEuler(_e.set(-(rig.pitch + b * 0.006 * calm) + (1 - turned) * (bed ? 0.1 : -0.12), rig.yaw + Math.PI + late, (bed ? 0.1 - (1 - turned) * 0.6 : 0) + Math.sin(T * 0.9) * 0.004 * calm, 'YXZ'))
    let dark = 0, open = 1.45 * (1 - ease(0.45, 0.86, t)) - 0.05 * Math.max(0, Math.sin(clamp((t - 0.86) / 0.16) * Math.PI)); if (!this.clunk && t > 0.84) { this.clunk = true; if (out < 0) g.sfx?.(bed ? 'cloth_flap' : this.kind === 'locker' ? 'door_metal_1' : 'cabinet_close', { at: this.at, volume: 0.3, pitch: bed ? 0.8 : 1.15 } as any) }
    if (t < 0.42 && out < 0) { // stepping up to it, or dropping to the floor
      const k = ease(0, 0.42, t), to = _w.copy(this.at).lerp(this.mid, bed ? -0.25 : -0.6).setY(bed ? this.at.y + 0.12 : this.at.y); eye.position.lerpVectors(this.from.at, to, k); if (bed) eye.position.y = this.from.at.y + (to.y - this.from.at.y) * k * k
      const facing = _p.setFromEuler(_e.set(bed ? -0.5 * k : -0.06, Math.atan2(this.mid.x - eye.position.x, this.mid.z - eye.position.z) + Math.PI, bed ? 0.55 * k : 0, 'YXZ')); eye.quaternion.slerpQuaternions(this.from.turn, facing, ease(0, 0.3, t)); dark = ease(0.24, 0.4, t)
    } else if (out >= 0) { // back into the room: the eye goes over into the ordinary view
      const k = ease(this.torn ? 0 : 0.12, OUT, out); if (!this.last.at.lengthSq()) { this.last.at.copy(inside); this.last.turn.copy(look) } eye.position.lerpVectors(this.last.at, _w.copy(eye.position), k); eye.quaternion.slerpQuaternions(this.last.turn, _p.copy(eye.quaternion), k); if (bed) eye.quaternion.multiply(_p.setFromEuler(_e.set(0, 0, Math.sin(k * Math.PI) * 0.3))); open = Math.max(open, 1.7 * ease(0, this.torn ? 0.12 : 0.3, out)); dark = 0.5 * ease(0.2, 0.32, out) * (1 - ease(0.34, 0.5, out))
    } else { eye.position.copy(inside); eye.quaternion.copy(look); if (rig.mode === 'third') { eye.fov = 68; eye.updateProjectionMatrix() } dark = 1 - ease(0.46, 0.66, t) }
    if (this.kind === 'crate') this.hinge.rotation.set(-open, 0, 0); else this.hinge.rotation.set(0, -open, 0); eye.updateMatrixWorld(); root.updateMatrixWorld(true); this.shade(dark)
  }
  private shade(k: number) { const S = this.black.style, i = this.g.render.rigs.indexOf(this.rig), v = this.g.render.views[i] ?? { x: 0, y: 0, w: 1, h: 1 }, pc = (x: number) => (x > 1.0001 ? `${x}px` : `${x * 100}%`); S.opacity = k.toFixed(2); S.left = pc(v.x); S.top = pc(v.y); S.width = pc(v.w); S.height = pc(v.h) }
  dispose() { this.black.remove(); this.root.removeFromParent(); for (const m of this.parts) { m.geometry.dispose(); const x = m.material as MeshBasicMaterial; x.map?.dispose(); x.dispose() } }
}

