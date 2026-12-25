// What those who are out do until the next round: a cloud that blows, a ghost that spooks, a bet on who will win.
import { Mesh, Object3D, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { clamp, damp, toColor, type Tint } from '../../core/math'
import { hook } from '../../gpu/shader'
import type { Player } from '../../input/input'
import { atDetail, egg, paintMaterial, Shop } from '../garage/bodyshop'
import type { Match } from '../match'
import type { Arena } from './arena'
import { t } from '../../ui/lines'

export type OutKind = 'cloud' | 'ghost' | 'bet'
const _d = new Vector3(), NOT = new Set(['pause', 'look', 'move'])
/** How far it reaches, how hard it blows, how long it rests, how long it warns. */
const KINDS = { cloud: { r: 2.1, push: 7.5, lift: 2.6, rest: 3.4, warn: 0.6, h: 4.2, speed: 8 }, ghost: { r: 1.7, push: 5.5, lift: 1.2, rest: 2.6, warn: 0.4, h: 0.7, speed: 7 } }

/** Its belly, which has the colour of its player, never lies in the shadow of the rest: it looks for shade outside of itself. */
const CLEAR = { name: 'clear', surface: 'spot.shadeAt += g.sunDir * 2.5;' }
/** Coats of those who came back into the game, for the next who are out: a shader goes with the last coat that wears it, and would be made again in every round. */
const coats = new WeakMap<Game, ReturnType<typeof paintMaterial>[]>()
function coat(g: Game, color: Tint) {
  let l = coats.get(g); if (!l) { coats.set(g, l = []); const all = l; g.onEnd(() => { for (const m of all) m.dispose(); coats.delete(g) }) }
  const m = l.pop() ?? hook(paintMaterial(g, color, '#ffffff', { plain: true }), CLEAR); toColor(color, m.userData.uPaint.value); m.opacity = 1; m.transparent = false; m.depthWrite = true; return m
}
function bodyOf(g: Game, kind: OutKind, color: Tint) {
  const b = new Object3D(), mat = coat(g, color), geo = atDetail(0.8, () => { const s = new Shop(), soft = kind === 'cloud' ? 'white' : 'paint'; if (kind === 'cloud') { for (const [x, y, z, r] of [[0, 0.1, 0, 0.62], [-0.62, -0.05, 0, 0.44], [0.62, -0.05, 0, 0.46], [-0.28, 0.3, -0.12, 0.44], [0.34, 0.34, -0.1, 0.4], [0, -0.1, 0.24, 0.5]] as const) s.put(egg(r, r * 0.86, r, { seg: 16 }), soft, { at: [x, y, z] }); s.put(egg(1.02, 0.12, 0.6, { seg: 18 }), 'paint', { at: [0, -0.36, 0] }) } else { s.put(egg(0.44, 0.62, 0.42, { seg: 18 }), soft, { at: [0, 0.35, 0] }); for (const [x, z] of [[0.24, 0], [-0.24, 0], [0, 0.22], [0, -0.22]]) s.put(egg(0.17, 0.24, 0.17, { seg: 10 }), soft, { at: [x, -0.18, z] }) } const y = kind === 'cloud' ? 0.16 : 0.5, z = kind === 'cloud' ? 0.66 : 0.36; s.put(egg(0.1, 0.14, 0.05), 'eye', { at: [0.18, y, z], mirror: true }); s.put(egg(0.05, 0.075, 0.03), 'pupil', { at: [0.17, y, z + 0.045], mirror: true }); const x = s.geometry(); x.deleteAttribute('skinIndex'); x.deleteAttribute('skinWeight'); return x }), mesh = new Mesh(geo, mat)
  mesh.castShadow = true; mesh.userData.noCollide = true; if (kind === 'ghost') { mat.transparent = true; mat.opacity = 0.62 } b.add(mesh); return b
}
function undress(g: Game, b: Object3D) { b.removeFromParent(); const m = b.children[0] as Mesh; m.geometry.dispose(); const l = coats.get(g); if (l) l.push(m.material as any); else (m.material as any).dispose() }
/** So that the first who is out does not come a moment late: a cloud as it is, and thin as it gets before those who are in. */
export function spiritsReady(g: Game, kind: OutKind) { if (kind === 'bet') return; const l = [false, true].map((thin) => { const b = bodyOf(g, kind, '#ffffff'); if (thin) ((b.children[0] as Mesh).material as any).transparent = true; return b }); void g.prepare(() => l); for (const b of l) undress(g, b) }
/** One player who is out, still in the game. */
export class Spirit {
  private body?: Object3D; private pos = new Vector3(); private vel = new Vector3(); private rest = 1.2; private warn = 0; private target?: Entity; private pickAt = 0; /** Whom they bet on. */ choice?: Player; private mark?: { remove(): void }; private t = 0; private thin = 1; /** Clouds drift off when the round is over: nothing stands before the winner. */ private gone = 1; private wide = 0.01
  constructor(readonly m: Match, readonly p: Player, readonly kind: OutKind, from: Vector3, readonly arena: Arena) {
    const g = m.g as any, local = p.local && !p.bot, hud = p.hud ?? g.hud; this.pos.copy(from); const act = this.actions(g)[0]
    if (kind === 'bet') { if (local) hud?.hint?.(t`Who will win? Choose with [move]`, { seconds: 5, icon: 'star' }); this.turn(0); return }
    const b = this.body = bodyOf(g, kind, p.color); b.scale.setScalar(0.01); g.scene.add(b); g.fx?.('vanish', this.pos)
    if (local) hud?.hint?.(kind === 'cloud' ? act ? t`You are a cloud now: [move] to drift, ${`[${act}]`} to blow` /* a button stands in the blank */ : t`You are a cloud now: [move] to drift` : act ? t`You are a ghost now: [move] to haunt, ${`[${act}]`} to spook` /* a button stands in the blank */ : t`You are a ghost now: [move] to haunt`, { seconds: 5 })
  }
  /** Where it is, for the view of somebody who steers it here. */
  get seen(): Vector3[] { return this.body && this.p.local && !this.p.bot ? [this.pos] : [] }
  private actions(g: Game) { return ['dash', 'attack', 'fire', 'jump', ...g.inputs.index.keys()].filter((n, i, l) => g.inputs.index.has(n) && !NOT.has(n) && l.indexOf(n) === i) }
  /** The next one still in, for the bet. */
  private turn(d: number) { const l = this.m.left, i = l.indexOf(this.choice!); if (!l.length) return; this.choice = l[(Math.max(0, i) + d + l.length) % l.length]; if (this.p.local && !this.p.bot) { this.mark?.remove(); const hud = (this.p as any).hud ?? (this.m.g as any).hud, e = this.choice.entity; if (e) this.mark = hud?.marker?.(e, { icon: 'star', color: this.p.color }) } }
  tick(dt: number) {
    const { p, m } = this, g = m.g as any; if (!m.running) { this.warn = 0; return } this.t += dt
    if (this.kind === 'bet') { if (this.t > 7) return; if (p.bot) { if (!this.pickAt) { this.pickAt = 1; this.turn(g.int(0, 3)) } return } const x = p.input.move.x; if (Math.abs(x) > 0.5 && this.pickAt <= 0) { this.pickAt = 0.3; this.turn(x > 0 ? 1 : -1) } else this.pickAt = Math.abs(x) < 0.2 ? 0 : this.pickAt - dt; return }
    const K = KINDS[this.kind], A = this.arena; let fire = false
    if (p.bot) { if (!this.target?.alive || this.pickAt < this.t) { this.pickAt = this.t + 3; const l = m.left; this.target = l.length ? g.pick(l).entity : undefined } const e = this.target; _d.set(0, 0, 0); if (e) { _d.copy(e.pos).sub(this.pos).setY(0); const l = _d.length(); if (l > 0.01) _d.multiplyScalar(Math.min(1, l / 1.5) / l); fire = l < 0.9 && this.rest < -1.6 } _d.multiplyScalar(0.6) }
    else { _d.copy(p.input.dir); for (const n of g.inputs.index.keys()) if (!NOT.has(n) && p.input.pressed(n)) fire = true }
    if (this.warn > 0) _d.multiplyScalar(0.25); const k = 1 - Math.exp(-5 * dt); this.vel.x += (_d.x * K.speed - this.vel.x) * k; this.vel.z += (_d.z * K.speed - this.vel.z) * k; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y = damp(this.pos.y, A.at.y + K.h, 3, dt)
    const dx = this.pos.x - A.at.x, dz = this.pos.z - A.at.z, d = Math.hypot(dx, dz), far = Math.min(A.r, A.ring) + 1; if (d > far) { this.pos.x = A.at.x + dx / d * far; this.pos.z = A.at.z + dz / d * far }
    this.rest -= dt; if (this.warn > 0) { this.warn -= dt; if (this.warn <= 0) this.blow(K) } else if (fire && this.rest <= 0) { this.warn = K.warn; this.rest = K.rest; g.telegraph?.({ shape: 'circle', at: [this.pos.x, A.at.y + 0.02, this.pos.z], size: K.r, seconds: K.warn, color: p.color }); g.sfx?.('charge', { at: this.pos, volume: 0.5 }) }
  }
  private blow(K: typeof KINDS.cloud) {
    const { m, p, pos } = this, g = m.g as any, y = this.arena.at.y; _d.set(pos.x, y + 0.1, pos.z); g.fx?.(this.kind === 'cloud' ? 'shockwave' : 'vanish', _d.clone(), { scale: 0.4, shake: false }); g.sfx?.('whoosh', { at: pos, volume: 0.9, pitch: this.kind === 'cloud' ? 0.8 : 1.5 }); if (p.local) p.input.rumble(0.4, 0.15)
    for (const q of m.left) { const e = q.entity!; const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = Math.hypot(dx, dz); if (d > K.r + 0.4 || e.pos.y > y + 3 || e.safe > 0) continue; const f = clamp(1.25 - d / K.r * 0.5, 0.5, 1.2), l = d || 1; e.push(new Vector3(dx / l * K.push * f, K.lift, dz / l * K.push * f)); this.arena.blame(q, p); q.input.rumble(0.6, 0.15) }
  }
  frame(dt: number) {
    const b = this.body; if (!b) return; b.visible = !this.m.g.replay?.playing && (this.m.running || this.gone > 0.02); this.gone = damp(this.gone, this.m.running ? 1 : 0, 9, dt); const mat = (b.children[0] as Mesh).material as any, cam = this.m.g.camera.three.position
    // Whoever is out must not hide those who are in: with somebody behind it, a cloud is hardly there.
    let over = 0; for (const q of this.m.left) { const e = q.entity; if (!e) continue; _d.copy(e.pos); _d.y += ((e as any).height ?? 1.4) * 0.5; _d.sub(cam); const l = _d.length(); _d.divideScalar(l); const a = (b.position.x - cam.x) * _d.x + (b.position.y - cam.y) * _d.y + (b.position.z - cam.z) * _d.z; if (a > l) continue; const x = b.position.x - cam.x - _d.x * a, y = b.position.y - cam.y - _d.y * a, z = b.position.z - cam.z - _d.z * a; over = Math.max(over, clamp((2.1 - Math.hypot(x, y, z)) / 0.7)) }
    this.thin = damp(this.thin, 1 - 0.68 * over, 9, dt); const full = this.kind === 'ghost' ? 0.62 : 1; mat.transparent = this.kind === 'ghost' || this.thin < 0.985; mat.opacity = full * this.thin; mat.depthWrite = !mat.transparent
    const s = this.wide = damp(this.wide, this.warn > 0 ? 1.05 : 0.8, 9, dt), t = this.m.g.clock.time; b.scale.set(s, s * (this.warn > 0 ? 0.8 : 1 + Math.sin(t * 2.4) * 0.03), s).multiplyScalar(Math.max(0.01, this.gone)); b.position.copy(this.pos); b.position.y += Math.sin(t * 1.9 + this.p.index) * 0.14; b.rotation.set(0, Math.atan2(cam.x - b.position.x, cam.z - b.position.z) + Math.sin(t * 0.7) * 0.25, 0)
  }
  end() { this.mark?.remove(); if (this.body) undress(this.m.g, this.body); this.body = undefined }
}
