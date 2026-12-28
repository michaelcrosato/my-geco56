// What blows do to a realistic vehicle: dents where it was struck, a bonnet, a boot or a door that comes loose, swings and flies off, lamps that go out, smoke. What is loose or gone and how much it has
// suffered are rules, the same for everybody; how a loose part swings is only seen.
import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type Object3D } from 'three'
import type { Entity } from '../../core/entity'
import { clamp } from '../../core/math'
import { GLOBALS } from '../../gpu/globals'
import type { Vehicle } from '../vehicle'
import { DENTS, Skin, type MotorModel, type Shape } from './motor'

/** Metres per second from which on a blow leaves a dent, opens the latch of a part near it, and tears off one that was loose. */
const DENT = 2.2, LATCH = 7, TEAR = 11
const _d = new Vector3(), _p = new Vector3()
interface Part { name: string; at: Vector3; loose: boolean; gone: boolean; angle: number; speed: number }
export class Damage {
  /** 0: as new, 1: it can take no more. */ total = 0; private list: { at: Vector3; push: Vector3; wide: number; hard: number }[] = []; private parts: Part[]; private was = new Vector3(); private smoke?: { stop?(): void; remove?(): void }
  constructor(readonly v: Vehicle, readonly m: MotorModel) {
    this.parts = m.names.filter((n) => !/slide/.test(n)).map((name) => { const at = m.shape.bones.find((b) => b.name === name)!.at.clone(); const box = middleOf(m.shape, m.shape.bones.findIndex((b) => b.name === name)); if (box) at.copy(box); return { name, at, loose: false, gone: false, angle: 0, speed: 0 } })
    m.skin.u.uRound.value = m.shape.bones.reduce((n, b, i) => /^wheel/.test(b.name) ? n | 1 << i : n, 0)
    v.on('crash', (i: { speed: number; normal: Vector3; other?: Entity }) => this.blow(i.normal, i.speed)); v.on('bump', (i: { speed: number; normal?: Vector3; other?: Entity }) => { if (i.normal) this.blow(i.normal, i.speed * 0.9, i.other) })
  }
  /** Is this part loose, or gone? */ state(name: string) { const p = this.parts.find((x) => x.name === name); return p?.gone ? 'gone' : p?.loose ? 'loose' : 'shut' }
  /** A blow that pushes it along n (in the world). */
  blow(n: Vector3, speed: number, by?: Entity) {
    if (speed < DENT) return; const { v } = this, h = v.half, k = v.scale.x, dir = _d.copy(n).applyQuaternion(v.quat.clone().invert()); dir.y *= 0.3; dir.normalize()
    // Where the line from the middle against the push meets the hull; where something struck it, a little towards that.
    const t = Math.min(h.x / Math.max(1e-3, Math.abs(dir.x)), h.z / Math.max(1e-3, Math.abs(dir.z))), at = _p.set(-dir.x * t, 0, -dir.z * t); if (by) { const q = by.pos.clone().sub(v.pos).applyQuaternion(v.quat.clone().invert()); if (Math.abs(dir.x) > Math.abs(dir.z)) at.z = clamp(q.z * 0.6, -h.z * 0.9, h.z * 0.9); else at.x = clamp(q.x * 0.6, -h.x * 0.9, h.x * 0.9) } at.divideScalar(k); at.y = h.y / k * 0.95
    const hard = clamp((speed - DENT) / 16), deep = 0.05 + hard * 0.3, dent = { at: at.clone(), push: dir.clone().multiplyScalar(deep), wide: 0.45 + hard * 0.5, hard: 0.25 + hard * 0.75 }, near = this.list.find((x) => x.at.distanceTo(at) < 0.6)
    if (near) { near.push.lerp(dent.push, 0.5).setLength(Math.min(0.42, near.push.length() + deep * 0.6)); near.wide = Math.max(near.wide, dent.wide); near.hard = Math.min(1, near.hard + dent.hard * 0.4) } else if (this.list.length < DENTS) this.list.push(dent); else { const i = this.list.reduce((a, x, j) => x.hard < this.list[a].hard ? j : a, 0); if (this.list[i].hard < dent.hard) this.list[i] = dent }
    this.total = Math.min(1, this.total + hard * hard * 0.4 + hard * 0.12); this.write(); let best: Part | undefined, d = 1.5; for (const p of this.parts) { if (p.gone) continue; const x = Math.hypot(p.at.x - at.x, p.at.z - at.z); if (x < d) { d = x; best = p } }
    if (best && speed > (best.loose ? TEAR : LATCH)) { if (best.loose && !/^door/.test(best.name) || best.loose && speed > TEAR + 3) this.tear(best); else if (!best.loose) { best.loose = true; best.speed = 2.5 } } v.emit('dent', { speed, at: v.local(at.x, at.y, at.z), total: this.total, part: best?.loose ? best.name : undefined })
  }
  private write() { const u = this.m.skin.u.uDents.value; u.fill(0); this.list.forEach((x, i) => u.set([x.at.x, x.at.y, x.at.z, x.wide, x.push.x, x.push.y, x.push.z, x.hard], i * 8)) }
  /** It comes off, and lies about for a while. */
  private tear(p: Part) {
    const { v, m } = this, { g } = v, i = m.shape.bones.findIndex((b) => b.name === p.name); p.gone = true; m.bones[p.name].scale.setScalar(1e-4); const made = pieceOf(v, m, i); if (!made) return; const { mesh, skin, mid } = made, at = v.local(mid.x, mid.y + 0.15, mid.z)
    const e = g.add(mesh, { pos: [at.x, at.y, at.z], tag: 'debris', life: 40, name: p.name }); e.quat.copy(v.quat); e._snap(); g.physics.add(e, { body: 'dynamic', shape: 'box', mass: 14, friction: 0.6, bounce: 0.25 }); e.vel.copy(v.vel).multiplyScalar(0.75); e.vel.y += 3.4; e.vel.x += g.range(-1.5, 1.5); e.vel.z += g.range(-1.5, 1.5); e.on('remove', () => skin.dispose())
  }
  /** As new again. */
  mend() { this.total = 0; this.list = []; this.write(); for (const p of this.parts) { p.loose = p.gone = false; p.angle = p.speed = 0; const b = this.m.bones[p.name]; b.scale.setScalar(1); if (this.m.meta.hinges?.[p.name]) b.rotation[this.m.meta.hinges[p.name][0]] = 0; else b.rotation.y = 0 } this.fume(false) }
  private fume(on: boolean) { if (on === !!this.smoke) return; if (!on) { this.smoke?.stop?.(); this.smoke?.remove?.(); this.smoke = undefined; return } this.smoke = this.v.g.fx?.('smoke', [0, this.v.half.y * 1.3, this.v.half.z * 0.7], { on: this.v, scale: 0.5, loop: true } as any) as any }
  /** Loose parts swing with every start, stop and bend, and the wind lifts a bonnet. */
  frame(dt: number) {
    const { v, m } = this; if (dt <= 0) return; _d.copy(v.vel).sub(this.was).divideScalar(Math.max(dt, 1 / 120)).clampLength(0, 40); this.was.copy(v.vel); _d.applyQuaternion(v._ob.quaternion.clone().invert()); this.fume(this.total > 0.62 && v.alive); const t = GLOBALS.gTime.value, fast = Math.abs(v.speed)
    for (const p of this.parts) {
      if (!p.loose || p.gone || v._boards) continue; const h = m.hinge(p.name), s = Math.sign(h.by), most = Math.abs(h.by), lid = !/^door/.test(p.name), side = p.at.x > 0 ? 1 : -1; let push = lid ? (/bonnet/.test(p.name) ? fast * fast * 0.045 + Math.sin(t * 31) * fast * 0.5 : fast * 0.4 * Math.sin(t * 23 + 1)) - 16 : -_d.x * side * 1.4 - _d.z * 0.8 - 0.6 + Math.sin(t * 9 + side) * fast * 0.05
      p.speed += (push - p.speed * (lid ? 2.2 : 1.6)) * dt; p.angle += p.speed * dt; if (p.angle < 0.03) { if (p.speed < -1.2 && !lid) v.g.sfx?.('impact_metal', { at: v, volume: 0.18, pitch: 1.3 }); p.angle = 0.03; p.speed = Math.abs(p.speed) * 0.35 + (lid ? fast * 0.02 : 0) } else if (p.angle > most) { p.angle = most; p.speed *= -0.3 } h.ob.rotation[h.axis] = p.angle * s
    }
  }
  end() { this.fume(false) }
}
/** The middle of what one bone carries. */
function middleOf(s: Shape, bone: number): Vector3 | undefined { const g = s.solid[0], c = g.attributes.color, a = g.attributes.position; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < a.count; i++) if (Math.round(c.getW(i) * 255) === bone) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } return x1 < x0 ? undefined : new Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) }
const pieces = new WeakMap<Shape, Map<number, { geo: BufferGeometry; mid: Vector3 } | null>>()
/** What one bone carries as a thing of its own, round its middle. */
function pieceOf(v: Vehicle, m: MotorModel, bone: number): { mesh: Object3D; skin: Skin; mid: Vector3 } | undefined {
  const s = m.shape; let all = pieces.get(s); if (!all) pieces.set(s, all = new Map()); let p = all.get(bone); if (p === undefined) {
    const g = s.solid[0], c = g.attributes.color, ix = g.index!, mid = middleOf(s, bone), list: number[] = [], to = new Map<number, number>(); for (let i = 0; i < ix.count; i += 3) if (Math.round(c.getW(ix.getX(i)) * 255) === bone) for (let k = 0; k < 3; k++) { const q = ix.getX(i + k); if (!to.has(q)) to.set(q, to.size); list.push(to.get(q)!) }
    if (!mid || !list.length) p = null; else { const geo = new BufferGeometry(); for (const [name, a] of Object.entries(g.attributes) as [string, BufferAttribute][]) { if (/^skin/.test(name)) continue; const n = a.itemSize, out = new (a.array.constructor as any)(to.size * n); for (const [from, i] of to) for (let k = 0; k < n; k++) out[i * n + k] = a.array[from * n + k]; if (name === 'position') for (let i = 0; i < to.size; i++) { out[i * 3] -= mid.x; out[i * 3 + 1] -= mid.y; out[i * 3 + 2] -= mid.z } geo.setAttribute(name, new BufferAttribute(out, n, a.normalized)) } geo.setIndex(list); p = { geo, mid } } all.set(bone, p)
  } if (!p) return; const skin = new Skin(v.g, m.name, {}), u = m.skin.u; skin.u.uPaint.value.copy(u.uPaint.value); skin.u.uPaint2.value.copy(u.uPaint2.value); skin.u.uWear.value = Math.max(0.2, u.uWear.value); const o = new Group(), mesh = new Mesh(p.geo, skin.solid); mesh.castShadow = mesh.receiveShadow = true; o.add(mesh); return { mesh: o, skin, mid: p.mid }
}
