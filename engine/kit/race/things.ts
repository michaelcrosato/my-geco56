// Things on the road that have to be dodged: rows of light stuff that make a chicane, something that rolls from side to side, slippery puddles.
import { InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three'
import type { Track, TrackDodge } from '../../world/track'
import { egg, lathe, rbox, tube, warp, type P3 } from '../garage/bodyshop'
import type { Hazard } from './driver'
import type { Race } from './race'

const UP: P3 = [-Math.PI / 2, 0, 0], Y = new Vector3(0, 1, 0), _m = new Matrix4(), _q = new Quaternion(), _t = new Quaternion(), _p = new Vector3(), _s = new Vector3()
interface Piece { x: number; y: number; z: number; yaw: number; r: number; gone: number; size: number; row: Hazard; color?: string }
interface Roller { d: TrackDodge; h: Hazard; x: number; y: number; z: number; yaw: number; at: number; turn: number; wide: number; r: number; phase: number }
interface Puddle { x: number; y: number; z: number; yaw: number; h: Hazard; r: number }
type Look = { piece: 'tyres' | 'cone' | 'bale' | 'crate' | 'snowman' | 'block' | 'pylon'; ball: string; wet: string; bits: string; /** Round a puddle, where white would not be seen. */ rim?: string }
const LOOKS: Record<string, Look> = {
  asphalt: { piece: 'tyres', ball: '#22242a', wet: '#17181d', bits: '#3a3c42' }, city: { piece: 'cone', ball: '#ff8a1f', wet: '#17181d', bits: '#ff8a3a' }, dirt: { piece: 'bale', ball: '#d9b45c', wet: '#4d3423', bits: '#d9b45c' }, desert: { piece: 'crate', ball: '#a8824e', wet: '#6b4a2c', bits: '#a8824e' }, beach: { piece: 'crate', ball: '#ff6a4d', wet: '#3fb4d6', bits: '#b98a56' }, jungle: { piece: 'crate', ball: '#7f7a68', wet: '#4a3a22', bits: '#a5794a' },
  snow: { piece: 'snowman', ball: '#ff5a2a', wet: '#2f7fd0', bits: '#ffffff' }, ice: { piece: 'snowman', ball: '#ff5a2a', wet: '#1f5fb0', bits: '#ffffff' }, castle: { piece: 'bale', ball: '#d9b45c', wet: '#4d3423', bits: '#d9b45c' }, lava: { piece: 'crate', ball: '#ff5a1f', wet: '#ff5a1f', bits: '#ff9a3c' }, toy: { piece: 'block', ball: '#ffd21f', wet: '#4fc3ff', bits: '#ffd21f' }, candy: { piece: 'block', ball: '#ff7ab8', wet: '#8a4a2c', bits: '#ff9ac8' },
  neon: { piece: 'pylon', ball: '#ff2fa8', wet: '#22e0ff', bits: '#22e0ff' }, space: { piece: 'pylon', ball: '#ff8a3d', wet: '#7fe3ff', bits: '#7fe3ff' }, rainbow: { piece: 'pylon', ball: '#ffe14d', wet: '#ff4fa3', bits: '#ffe14d' },
}

export class Things {
  private pieces: Piece[] = []; private rollers: Roller[] = []; private puddles: Puddle[] = []; private look: Look; /** One group for each row, so that rows out of sight cost nothing. */ private stuff: { m: InstancedMesh; row: Piece[] }[] = []; private balls?: InstancedMesh; private dirty = true
  /** What drivers steer round. */ readonly hazards: Hazard[] = []
  constructor(readonly race: Race) {
    const T = race.track, F = T.furniture, S = T.style, len = T.length; this.look = LOOKS[T.styleName] ?? LOOKS.asphalt
    for (const d of T.dodges) {
      const a = T.at(d.t), wide = a.width / 2, yaw = Math.atan2(a.dir.x, a.dir.z)
      if (d.kind === 'blocks') {
        // Closed from one edge to a little past the middle: the way is on the other side.
        const side = d.side < 0 ? -1 : 1, n = Math.max(2, Math.round((wide - 0.4) / 1.35)), from = wide - 0.7, mid = side * (from - (n - 1) * 0.675), h: Hazard = { x: 0, z: 0, s: d.t * len, side: mid, r: (n - 1) * 0.675 + 0.6, pass: -side }; this.hazards.push(h)
        for (let k = 0; k < n; k++) { const at = T.at(d.t, side * (from - k * 1.35)); this.pieces.push({ x: at.pos.x, y: at.pos.y, z: at.pos.z, yaw: yaw + (this.look.piece === 'bale' || this.look.piece === 'block' ? Math.PI / 2 : k), r: 0.62, gone: 0, size: 1, row: h, color: S.trim[k % 2] }) }
      } else if (d.kind === 'roller') { const h: Hazard = { x: 0, z: 0, s: d.t * len, side: d.side, r: 1.1 }; this.hazards.push(h); this.rollers.push({ d, h, x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw, at: 0, turn: 0, wide: wide - 1.3, r: 1.05, phase: d.t * 40 }) }
      else { const at = T.at(d.t, d.side), h: Hazard = { x: at.pos.x, z: at.pos.z, s: d.t * len, side: d.side, r: 1.25 }; this.hazards.push(h); this.puddles.push({ x: at.pos.x, y: at.pos.y, z: at.pos.z, yaw, h, r: 1.25 }) }
    }
    const many = (geo: BufferGeometry, n: number, name: string) => { const m = new InstancedMesh(geo, F.mat(), n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.noCollide = true; m.name = name; F.root.add(m); return m }
    if (this.pieces.length) {
      const geo = this.shape(T); for (const h of new Set(this.pieces.map((p) => p.row))) {
        const row = this.pieces.filter((p) => p.row === h), m = many(geo, row.length, 'things to dodge'); row.forEach((p, i) => { m.setColorAt(i, race.tint(p.color ?? '#ffffff')); this.place(m, i, p) }); m.computeBoundingSphere(); m.frustumCulled = true; this.stuff.push({ m, row })
      }
    }
    if (this.rollers.length) this.balls = many(F.shape((s) => { const c = this.look.ball, glow = T.style.glow && T.styleName !== 'lava'; s.put(egg(1.05, 1.05, 1.05, { seg: 22 }), glow ? 'glow' : { c, r: 0.7 }); for (let k = 0; k < 3; k++) s.put(lathe([[1.0, -0.13], [1.075, -0.11], [1.09, 0], [1.075, 0.11], [1.0, 0.13]], 22), k ? 'white' : 'paint', { rot: [k * Math.PI / 3, k * 0.4, 0] }) }), this.rollers.length, 'rollers')
    if (this.puddles.length) { const m = many(F.shape((s) => { s.put(warp(lathe([[1.5, -0.02], [1.66, 0.03], [1.84, -0.02]], 36, 1), (x, y, z) => { const b = Math.atan2(-y, x), k = 1 + 0.14 * Math.sin(b * 3 + 1) + 0.09 * Math.sin(b * 5 + 2); return [x * k, z, -y * k] }), { c: this.look.rim ?? '#ffffff', r: 0.4, g: 0.5 }); s.put(warp(egg(1.45, 0.05, 1.45, { seg: 30, lat: [0, 0.25] }), (x, y, z) => { const a = Math.atan2(z, x), k = 1 + 0.14 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 5 + 2); return [x * k, y, z * k] }), { c: this.look.wet, r: 0.06, m: 0.2, k: 1 }) }), this.puddles.length, 'puddles'); m.castShadow = false; this.puddles.forEach((p, i) => m.setMatrixAt(i, _m.compose(_p.set(p.x, p.y + 0.025, p.z), _q.setFromAxisAngle(Y, p.yaw), _s.set(1, 1, 1)))) }
  }
  private shape(T: Track) {
    const F = T.furniture, k = this.look.piece; if (k === 'tyres') return F.tyreStack(); if (k === 'cone') return F.cone(); if (k === 'bale') return F.bale(); if (k === 'block') return F.blockPiece()
    return F.shape((s) => {
      if (k === 'crate') { s.put(rbox(0.95, 0.95, 0.95, 0.04, 2), { c: '#b98a56', r: 0.85 }, { at: [0, 0.48, 0] }); for (const y of [0.09, 0.87]) s.put(rbox(1.0, 0.14, 1.0, 0.02), { c: '#8a6038', r: 0.85 }, { at: [0, y, 0] }); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.put(rbox(0.13, 0.95, 0.13, 0.02), { c: '#8a6038', r: 0.85 }, { at: [x * 0.44, 0.48, z * 0.44] }) }
      else if (k === 'snowman') { for (const [r, y] of [[0.44, 0.36], [0.32, 0.94], [0.23, 1.38]]) s.put(egg(r, r * 0.95, r, { seg: 16 }), 'white', { at: [0, y, 0] }); s.put(lathe([[0.05, 0], [0, 0.26]], 8), { c: '#ff7a1f', r: 0.7 }, { at: [0, 1.38, 0.2] }); for (const x of [-0.08, 0.08]) s.put(egg(0.03, 0.03, 0.03), 'black', { at: [x, 1.45, 0.2] }); s.put(lathe([[0.27, -0.05], [0.3, 0], [0.27, 0.05]], 14), 'paint', { at: [0, 1.18, 0], rot: UP }); s.put(tube([[-0.3, 1, 0], [-0.7, 1.25, 0]], 0.03, { seg: 5 }), 'wood'); s.put(tube([[0.3, 1, 0], [0.7, 1.3, 0]], 0.03, { seg: 5 }), 'wood') }
      else { s.put(rbox(0.62, 0.14, 0.62, 0.05, 2), 'dark', { at: [0, 0.07, 0] }); s.put(lathe([[0.2, 0], [0.13, 1.05], [0, 1.1]], 14), 'glow', { at: [0, 0.14, 0], rot: UP }) }
    })
  }
  tick(dt: number) {
    const { race } = this
    for (const b of this.rollers) {
      const was = b.at, k = race.time * 1.05 + b.phase; b.at = Math.sin(k) * b.wide; b.h.side = b.at; b.turn -= (b.at - was) / b.r; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); const x = b.x - c * b.at, z = b.z + s * b.at // right of a road that runs along yaw
      for (const r of race.racers) { const v = r.vehicle; if (r.done || v.safe > 0 || r.star > 0 || Math.abs(v.pos.y - b.y) > 2.2 || (v.pos.x - x) ** 2 + (v.pos.z - z) ** 2 > (b.r + v.half.x * 0.8) ** 2) continue; race.strike(r, { kind: 'roller', toss: 3, seconds: 0.95 }) }
    }
    for (const p of this.puddles) for (const r of race.racers) { const v = r.vehicle; if (r.done || !v.grounded || v.safe > 0 || r.star > 0 || v.vel.lengthSq() < 60 || (v.pos.x - p.x) ** 2 + (v.pos.z - p.z) ** 2 > p.r * p.r || Math.abs(v.pos.y - p.y) > 1) continue; v.spinOut(0.6, { keep: 0.72 }); race.sound('item_drop', v, 0.8); race.burst('dust', v, this.look.wet, 12) }
    for (const p of this.pieces) {
      if (p.gone > 0) { p.gone -= dt; if (p.gone <= 0) this.dirty = true; continue }
      for (const r of race.racers) {
        const v = r.vehicle; if (r.done || (v.pos.x - p.x) ** 2 + (v.pos.z - p.z) ** 2 > (p.r + v.half.x * 0.75) ** 2 || v.pos.y - p.y > 1.1) continue
        // Light enough to smash through: with speed to spare it costs nothing, otherwise a good part of it.
        p.gone = 7; this.dirty = true; race.burst('dust', { pos: _p.set(p.x, p.y + 0.4, p.z), vel: v.vel }, this.look.bits, 12); race.burst('sparks', { pos: _p.set(p.x, p.y + 0.4, p.z), vel: v.vel }, this.look.bits, 7); race.sound('smash', v, 0.8)
        if (!(v.boosting > 0 || r.star > 0 || v.safe > 0)) { const keep = v.vel.length() > v.tune.speed * 0.45 ? 0.72 : 1; v.vel.x *= keep; v.vel.z *= keep } v.emit('smash'); break
      }
    }
  }
  private place(m: InstancedMesh, i: number, p: Piece) { m.setMatrixAt(i, _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(Y, p.yaw), _s.setScalar(Math.max(0.001, p.size)))) }
  frame(dt: number) {
    for (const { m, row } of this.stuff) { let moving = this.dirty; row.forEach((p, i) => { const want = p.gone > 0 ? 0 : 1; if (p.size !== want) { moving = true; p.size = want ? Math.min(1, p.size + dt * 4) : 0 } if (moving) this.place(m, i, p) }); if (moving) m.instanceMatrix.needsUpdate = true } this.dirty = false
    const b = this.balls; if (b) { this.rollers.forEach((r, i) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); _q.setFromAxisAngle(Y, r.yaw); _t.setFromAxisAngle(_s.set(0, 0, 1), r.turn); b.setMatrixAt(i, _m.compose(_p.set(r.x - c * r.at, r.y + r.r, r.z + s * r.at), _q.multiply(_t), _s.set(1, 1, 1))) }); b.instanceMatrix.needsUpdate = true }
  }
}
