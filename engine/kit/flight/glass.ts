// What a pilot sees on the glass: where the shots go, who is out there, what is coming, and how the craft is doing. Drawn on one canvas per player, in the colours of the theme.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import type { Entity } from '../../core/entity'
import { clamp, damp } from '../../core/math'
import { Vehicle } from '../vehicle'
import { hostile, middle, sizeOf } from './arms'

const _v = new Vector3(), _w = new Vector3(), _f = new Vector3(), _r = new Vector3(), _u = new Vector3(), TAU = Math.PI * 2
interface Seen { x: number; y: number; front: boolean; inside: boolean; r: number; d: number }
export class Glass {
  readonly el = document.createElement('canvas'); private x = this.el.getContext('2d')!; private w = 0; private h = 0; private u = 1; private k = 1
  private ink = '#fff'; private accent = '#6cf'; private good = '#6f8'; private bad = '#f54'; private warn = '#fc4'; private font = 'sans-serif'; private age = 9
  private hits: { from: Vector3; t: number }[] = []; private tick = 0; private kill = 0; private jolt = 0; private show = 0; private hp = 1; private sh = 1; private speed = 0; private box = 1; private off: (() => void)[] = []; private note = ''; private noteT = 0
  constructor(readonly g: Game, readonly p: Player, readonly v: Vehicle) {
    this.el.className = 'fl-glass'; this.el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .25s'; this.el.dataset.world = ''; const hud = p.hud?.el; if (hud) hud.insertBefore(this.el, hud.firstChild)
    const say = (s: string, t = 1.4) => { this.note = s; this.noteT = t }
    this.off.push(v.on('incoming', (i: any) => { if (i.from?.pos) { const old = this.hits.find((h) => h.from.distanceTo(i.from.pos) < 60); old ? (old.t = 1, old.from.copy(i.from.pos)) : this.hits.push({ from: i.from.pos.clone(), t: 1 }); this.jolt = 1 } }), v.on('overheat', () => say('OVERHEATED', 1.8)), v.on('dry', () => say('NO MISSILES')), v.on('draw', (a: any) => say(a.name.toUpperCase(), 1)),
      g.on('hurt', (e: Entity, i: any) => { if (i.from === v && e !== v) { this.tick = 1; if (e.hp <= 0) this.kill = 1 } }), g.on('shield', (_e: Entity, i: any) => { if (i.from === v) this.tick = Math.max(this.tick, 0.7) }))
  }
  remove() { this.el.remove(); for (const f of this.off) f() }
  private theme() { const s = getComputedStyle(this.g.root), c = (n: string, d: string) => s.getPropertyValue(n).trim() || d; this.ink = c('--g-hud', c('--g-ink', '#fff')); this.accent = c('--g-accent', '#6cf'); this.good = c('--g-good', '#6f8'); this.bad = c('--g-bad', '#f54'); this.warn = c('--g-warn', '#fc4'); this.font = c('--g-font', 'sans-serif')
    // An accent as red as a foe would mislead.
    const rgb = (t: string) => { this.x.fillStyle = '#000'; this.x.fillStyle = t; const h = String(this.x.fillStyle); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) }, a = rgb(this.accent), b = rgb(this.bad); if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.45) this.accent = '#8fd8ff' }
  /** Where something is on this glass. */
  private see(e: Vector3, r: number, out: Seen): Seen { const cam = this.g.render.rigs[Math.min(this.p.view, this.g.render.rigs.length - 1)].three; _v.copy(e).applyMatrix4(cam.matrixWorldInverse); out.d = _v.length(); const z = -_v.z; out.front = z > 0.1; const f = this.h / 2 / Math.tan(cam.fov * Math.PI / 360); out.x = this.w / 2 + _v.x / Math.max(0.1, Math.abs(z)) * f; out.y = this.h / 2 - _v.y / Math.max(0.1, Math.abs(z)) * f; out.r = r / Math.max(1, z) * f; out.inside = out.front && out.x > 0 && out.y > 0 && out.x < this.w && out.y < this.h; if (!out.front) { out.x = this.w - out.x; out.y = this.h - out.y } return out }
  private line(c: string, w = 1.5, a = 1) { const x = this.x; x.strokeStyle = c; x.fillStyle = c; x.lineWidth = w * this.u; x.globalAlpha = a * this.show }
  /** Draws the path with a dark edge, so that it reads on a bright sky as well. */
  private put() { const x = this.x, c = x.strokeStyle, w = x.lineWidth, a = x.globalAlpha; if (c !== '#000000') { x.strokeStyle = '#000'; x.lineWidth = w + 2.2 * this.u; x.globalAlpha = a * 0.32; x.stroke(); x.strokeStyle = c; x.lineWidth = w; x.globalAlpha = a } x.stroke() }
  private text(s: string, x: number, y: number, size: number, align: CanvasTextAlign = 'center', weight = 700) { const c = this.x; c.font = `${weight} ${size * this.u}px ${this.font}`; c.textAlign = align; c.textBaseline = 'middle'; const f = c.fillStyle, a = c.globalAlpha; c.globalAlpha = a * 0.55; c.fillStyle = '#000'; c.fillText(s, x + this.u, y + this.u); c.globalAlpha = a; c.fillStyle = f; c.fillText(s, x, y) }
  private arc(cx: number, cy: number, r: number, a: number, b: number) { const c = this.x; c.beginPath(); c.arc(cx, cy, r, a, b); this.put() }
  /** Four corners round a thing. */
  private corners(x: number, y: number, r: number, l: number, turn = 0) { const c = this.x; c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(a * r, b * (r - l)); c.lineTo(a * r, b * r); c.lineTo(a * (r - l), b * r) } this.put(); c.restore() }

  frame(dt: number) {
    const { g, v, p, x } = this, hidden = g.filming || g.over || g.demo || p.camera.inShot; this.show = damp(this.show, hidden ? 0 : v.alive ? 1 : 0.25, 9, dt); if ((this.age += dt) > 1) { this.age = 0; this.theme() }
    const rects = g.render.rects(), [, , w, h] = rects[p.view] ?? rects[0], dpr = Math.min(w * h > 1.5e6 ? 1.25 : 2, devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr); if (this.el.width !== W || this.el.height !== H) { this.el.width = W; this.el.height = H }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); if (this.show < 0.01) return; x.scale(dpr, dpr); this.w = w; this.h = h; this.k = dpr; const u = this.u = (p.hud as any).u, cx = w / 2, cy = h / 2, s: Seen = { x: 0, y: 0, front: false, inside: false, r: 0, d: 0 }, R = Math.min(118 * u, h * 0.27, w * 0.36), gun = v.gun
    x.lineCap = 'round'; x.lineJoin = 'round'; this.tick = Math.max(0, this.tick - dt * 5); this.kill = Math.max(0, this.kill - dt * 2.4); this.jolt = Math.max(0, this.jolt - dt * 3); this.noteT -= dt; const T = v.target?.alive ? v.target : undefined, blink = Math.sin(g.clock.time * 14) > -0.2

    // Who is out there. Friends by their colour, foes with a small mark, the target with corners, a name and its state.
    let edge: { a: number; c: string; big: boolean; d: number }[] = []; const foe = (e: Entity) => hostile(v, e), mates: Entity[] = []
    for (const e of g.entities) {
      if (!e.alive || e === v || e.is('shot') && !e.is('missile')) continue; const bad = e.is('missile') ? v._hunted.includes(e) : e.maxHp > 0 && foe(e); if (!bad && !(e instanceof Vehicle && v.team && e.team === v.team)) continue
      const at = middle(e, _w); if (at.distanceToSquared(v.pos) > 1500 * 1500) continue; this.see(e.age < 0.05 ? at : at.sub(e.pos).add(e._ob.position), sizeOf(e), s); const main = e === T, shot = e.is('missile'); if (!bad) mates.push(e)
      if (s.inside) {
        if (main) {
          const r = this.box = damp(this.box, clamp(s.r * 1.15, 13 * u, h * 0.34), 16, dt); this.line(this.bad, 2.2); this.corners(s.x, s.y, r, Math.min(r * 0.45, 12 * u)); const y = s.y + r + 11 * u, name = e.name || (e instanceof Vehicle && e.big ? 'Cruiser' : '')
          if (name) this.text(name, s.x, s.y - r - 11 * u, 11.5); this.line(this.ink, 1, 0.9); this.text(`${Math.round(s.d / 10) * 10} m`, s.x + r + 8 * u, s.y, 11, 'left'); const bw = Math.max(34 * u, Math.min(r * 1.5, 90 * u)), hp = clamp(e.hp / e.maxHp), V = e as Vehicle
          this.line('#000', 5, 0.45); x.beginPath(); x.moveTo(s.x - bw / 2, y); x.lineTo(s.x + bw / 2, y); this.put(); if (hp > 0.01) { this.line(this.bad, 3); x.beginPath(); x.moveTo(s.x - bw / 2, y); x.lineTo(s.x - bw / 2 + bw * hp, y); this.put() } if (V.maxShield > 0 && V.shield > 1) { this.line(this.accent, 2.4); x.beginPath(); x.moveTo(s.x - bw / 2, y + 5 * u); x.lineTo(s.x - bw / 2 + bw * V.shield / V.maxShield, y + 5 * u); this.put() }
          if (v.lock > 0.02) { const full = v.lock >= 1, q = r + (1 - v.lock) * 46 * u; this.line(full ? this.warn : this.ink, full ? 2.6 : 1.6, full && !blink ? 0.4 : 1); this.corners(s.x, s.y, q * 1.06, q * 0.5, Math.PI / 4 + (1 - v.lock) * 2.4); if (full) this.text('LOCKED', s.x, y + 17 * u, 11) }
        } else if (shot) { this.line(this.warn, 2, blink ? 1 : 0.35); x.beginPath(); x.moveTo(s.x, s.y - 8 * u); x.lineTo(s.x + 8 * u, s.y); x.lineTo(s.x, s.y + 8 * u); x.lineTo(s.x - 8 * u, s.y); x.closePath(); this.put() }
        else if (bad) { const part = !!(e as any).hull, r = clamp(s.r * 1.1, (part ? 4 : 7) * u, 60 * u); this.line(this.bad, 1.4, (part ? 0.6 : 0.85) * clamp(1.5 - s.d / 1500)); if (part) { x.beginPath(); x.moveTo(s.x, s.y - r); x.lineTo(s.x + r, s.y); x.lineTo(s.x, s.y + r); x.lineTo(s.x - r, s.y); x.closePath(); this.put() } else this.corners(s.x, s.y, r, r * 0.4) }
        else { this.line(this.good, 1.6, 0.85); const q = Math.max(s.r, 6 * u) + 8 * u; x.beginPath(); x.moveTo(s.x - 5 * u, s.y - q - 5 * u); x.lineTo(s.x, s.y - q); x.lineTo(s.x + 5 * u, s.y - q - 5 * u); this.put(); if (e.name && s.d < 500) this.text(e.name, s.x, s.y - q - 14 * u, 10.5) }
      } else if (bad && (!(e as any).hull || main)) edge.push({ a: Math.atan2(s.y - cy, s.x - cx), c: shot ? this.warn : this.bad, big: main || shot, d: s.d - (main || shot ? 2000 : 0) })
    }
    edge = edge.sort((a, b) => a.d - b.d).slice(0, 6); const ex = Math.min(w * 0.4, R * 2.2), ey = Math.min(h * 0.38, R * 1.55)
    for (const e of edge) { const q = e.big ? 11 : 7.5, px = cx + Math.cos(e.a) * ex, py = cy + Math.sin(e.a) * ey; this.line(e.c, 1, e.big ? (e.c === this.warn && !blink ? 0.4 : 1) : 0.75); x.save(); x.translate(px, py); x.rotate(Math.atan2(Math.sin(e.a) * ex, Math.cos(e.a) * ey)); x.beginPath(); x.moveTo(q * u, 0); x.lineTo(-q * 0.8 * u, q * 0.8 * u); x.lineTo(-q * 0.3 * u, 0); x.lineTo(-q * 0.8 * u, -q * 0.8 * u); x.closePath(); x.fill(); x.restore(); if (e.big && e.d > -1990) this.text(`${Math.round((e.d + 2000) / 10) * 10}`, px - Math.cos(e.a) * 22 * u, py - Math.sin(e.a) * 18 * u, 11) }

    // Lead mark: put the middle of the picture on it and fire.
    let on = false; if (T && gun && gun.o.speed && !gun.seeks) { const L = v.leadOf(T, gun.o.speed, _w), far = L.distanceTo(v.pos), reach = far - sizeOf(T) < gun.o.range; this.see(L, 1, s); if (s.inside) { const near = Math.hypot(s.x - cx, s.y - cy) < Math.max(gun.o.assist * h, 16 * u); on = reach && near; this.line(on ? this.warn : reach ? this.accent : this.ink, on ? 2.6 : 1.8, reach ? 1 : 0.45); this.arc(s.x, s.y, (on ? 9 : 8) * u, 0, TAU); x.beginPath(); x.arc(s.x, s.y, 1.8 * u, 0, TAU); x.fill() } }
    // The sight, what the guns are doing, and the nose when it lags behind.
    const looks = v.steerBy === 'look' && (v.kind === 'ship' || v.kind === 'plane'); _f.set(0, 0, 1).applyQuaternion(v._ob.quaternion); this.see(_v.copy(v.mid).applyQuaternion(v._ob.quaternion).add(v._ob.position).addScaledVector(_f, 320).clone(), 1, s); const sx = looks ? cx : s.x, sy = looks ? cy : s.y
    this.line(on ? this.warn : this.ink, 2, 0.95); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), q = Math.sin(a), g0 = (6 + (gun?.hot ?? 0) * 5) * u; x.beginPath(); x.moveTo(sx + c * g0, sy + q * g0); x.lineTo(sx + c * (g0 + 6 * u), sy + q * (g0 + 6 * u)); this.put() } x.beginPath(); x.arc(sx, sy, 1.5 * u, 0, TAU); x.fill()
    if (looks && s.front) { const d = Math.hypot(s.x - cx, s.y - cy - 0), q = clamp(d / (60 * u) - 0.5); if (q > 0) { this.line(this.ink, 1.6, 0.7 * q); this.arc(s.x, s.y, 5 * u, 0, TAU) } }
    const heat = gun ? gun.o.charge ? gun.charged : gun.hot : 0; if (heat > 0.02) { this.line(gun!.jammed || gun!.o.charge ? this.warn : this.ink, 3, 0.9); this.arc(sx, sy, 21 * u, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * heat) }
    if (this.tick > 0) { this.line(this.kill > 0 ? this.bad : this.ink, this.kill > 0 ? 3.4 : 2.4, Math.min(1, this.tick * 1.6 + this.kill)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, r0 = (13 + this.kill * 8) * u, c = Math.cos(a), q = Math.sin(a); x.beginPath(); x.moveTo(sx + c * r0, sy + q * r0); x.lineTo(sx + c * (r0 + 9 * u), sy + q * (r0 + 9 * u)); this.put() } }

    // Where hits come from.
    const cam = p.camera.three; for (const q of this.hits) { q.t -= dt * 0.8; if (q.t <= 0) continue; _v.copy(q.from).applyMatrix4(cam.matrixWorldInverse); const a = Math.atan2(-_v.y + (_v.z > 0 ? 0.001 : 0), _v.x), flat = Math.abs(_v.z) > Math.hypot(_v.x, _v.y) * 3 && _v.z < 0; this.line(this.bad, flat ? 3 : 7, Math.min(1, q.t * 1.5) * (flat ? 0.6 : 0.85)); if (flat) this.arc(cx, cy, R * 0.8, 0, TAU); else this.arc(cx, cy, R * 0.8, a - 0.3, a + 0.3) } this.hits = this.hits.filter((q) => q.t > 0)

    // Left arc speed and burner, right arc shield and hull.
    const T0 = v.tune.speed * 1.4, span = 0.62; this.speed = damp(this.speed, v.vel.length(), 8, dt); this.hp = damp(this.hp, v.maxHp ? v.hp / v.maxHp : 1, 10, dt); this.sh = damp(this.sh, v.maxShield ? v.shield / v.maxShield : 0, 10, dt); const G = R * 1.12, bar = (side: 1 | -1, r: number, k: number, c: string, wide: number, a = 1) => { const m = side > 0 ? 0 : Math.PI, from = m + side * span, to = m - side * span; this.line('#000', wide + 2.5, 0.35); this.arc(cx, cy, r, Math.min(from, to), Math.max(from, to)); this.line(this.ink, wide, 0.14); this.arc(cx, cy, r, Math.min(from, to), Math.max(from, to)); if (k > 0.004) { const end = from + (to - from) * clamp(k); this.line(c, wide, a); this.arc(cx, cy, r, Math.min(from, end), Math.max(from, end)) } }
    const low = this.hp < 0.3, side = Math.cos(span), drop = Math.sin(span); bar(-1, G, this.speed / T0, this.ink, 4.5, 0.9); if (v.tune.nitro > 0) bar(-1, G + 8 * u, v.nitro, this.accent, 3); bar(1, G, this.hp, low ? this.bad : this.good, 4.5, low && !blink ? 0.45 : 1); if (v.maxShield) bar(1, G + 8 * u, this.sh, this.accent, 3)
    this.line(this.ink, 1, 0.92); this.text(`${Math.round(this.speed * 3.6)}`, cx - G * side - 4 * u, cy + G * drop + 14 * u, 14, 'right', 800); this.line(this.ink, 1, 0.55); this.text('KM/H', cx - G * side - 4 * u, cy + G * drop + 28 * u, 8.5, 'right'); this.line(low ? this.bad : this.ink, 1, 0.92); this.text(`${Math.ceil(Math.max(0, v.hp))}`, cx + G * side + 4 * u, cy + G * drop + 14 * u, 14, 'left', 800); this.line(this.ink, 1, 0.55); this.text('HULL', cx + G * side + 4 * u, cy + G * drop + 28 * u, 8.5, 'left')
    if (v.kind === 'plane') { const y = v.pos.y - Math.max(g.terrainHeight?.(v.pos.x, v.pos.z) ?? 0, 0); this.line(y < 25 ? this.warn : this.ink, 1, 0.8); this.text(`${Math.max(0, Math.round(y))} M`, cx - G * side - 4 * u, cy - G * drop - 12 * u, 10, 'right') }

    // Below: the radar, a disc seen from behind with stalks for height, and the weapons.
    const rr = Math.min(58 * u, w * 0.15), ry = rr * 0.42, tall = h > w * 1.2 && p.device === 'touch', by = tall ? cy - R * 1.75 : h - ry - 40 * u, reach = 700 // held upright, thumbs cover the bottom
    this.line('#04080f', 1, 0.42); x.beginPath(); x.ellipse(cx, by, rr, ry, 0, 0, TAU); x.fill(); this.line(this.ink, 1.2, 0.4); x.beginPath(); x.ellipse(cx, by, rr, ry, 0, 0, TAU); this.put(); this.line(this.ink, 1, 0.2); x.beginPath(); x.ellipse(cx, by, rr * 0.5, ry * 0.5, 0, 0, TAU); x.moveTo(cx - rr * 0.7, by - ry * 0.7); x.lineTo(cx, by); x.lineTo(cx + rr * 0.7, by - ry * 0.7); this.put()
    const yaw = p.camera.yaw; _r.set(-Math.cos(yaw), 0, Math.sin(yaw)); _u.set(Math.sin(yaw), 0, Math.cos(yaw)); const dot = (e: Entity, c: string, big: boolean) => { _v.copy(e.pos).sub(v.pos); const y = clamp(_v.y / reach, -1, 1); _v.y = 0; const l = _v.length(), k = Math.min(1, Math.sqrt(l / reach)) / (l || 1), px = cx + _v.dot(_r) * k * rr, py = by - _v.dot(_u) * k * ry, top = py - y * ry * 1.6; this.line(c, 1.2, 0.5); x.beginPath(); x.moveTo(px, py); x.lineTo(px, top); this.put(); this.line(c, 1, 1); x.beginPath(); x.arc(px, top, (big ? 3.6 : 2.3) * u, 0, TAU); x.fill() }
    for (const e of mates) dot(e, this.good, (e as any).big); for (const e of g.entities) if (e.maxHp > 0 && e.alive && !(e as any).hull && foe(e) && e.pos.distanceToSquared(v.pos) < 4e6) dot(e, this.bad, e === T || !!(e as any).big); for (const m of v._hunted) dot(m, this.warn, true); this.line(this.ink, 1, 0.95); x.beginPath(); x.moveTo(cx, by - 4 * u); x.lineTo(cx + 3 * u, by + 3 * u); x.lineTo(cx - 3 * u, by + 3 * u); x.closePath(); x.fill()
    const ty = tall ? by + ry + 20 * u : h - 17 * u, sk = v.arms.find((a) => a.seeks); if (gun) { const n = isFinite(gun.o.ammo) ? `  ${gun.loaded}` : '', out = isFinite(gun.o.ammo) && gun.loaded < 1; this.line(gun.jammed || out ? this.warn : this.ink, 1, 1); this.text((gun.name + n).toUpperCase(), cx - (sk && sk !== gun ? 10 * u : 0), ty, 11.5, sk && sk !== gun ? 'right' : 'center', 800) }
    if (sk && sk !== gun) for (let i = 0; i < Math.min(8, sk.o.ammo); i++) { this.line(i < sk.loaded ? v.lock >= 1 ? this.warn : this.accent : this.ink, 1, i < sk.loaded ? 1 : 0.25); const px = cx + (8 + i * 8) * u; x.beginPath(); x.moveTo(px, ty - 6 * u); x.lineTo(px + 2.4 * u, ty - 2 * u); x.lineTo(px + 2.4 * u, ty + 5 * u); x.lineTo(px - 2.4 * u, ty + 5 * u); x.lineTo(px - 2.4 * u, ty - 2 * u); x.closePath(); x.fill() }
    if (v._hunted.length) { this.line(this.warn, 1, blink ? 1 : 0.3); this.text('MISSILE', cx, cy - R * 0.62, 15, 'center', 800) } else if (this.noteT > 0) { this.line(this.warn, 1, Math.min(1, this.noteT * 3)); this.text(this.note, cx, cy - R * 0.62, 12, 'center', 800) }
    x.globalAlpha = 1
  }
}
