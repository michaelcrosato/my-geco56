// Pictures of what the minds know: what they see and feel, for players, and the map, ways and views, for debugging.
import { BufferGeometry, type Camera, CapsuleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { clamp } from '../core/math'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { check } from '../core/errors'
import { Shader } from '../gpu/shader'
import type { Ai } from './ai'
import type { Brain } from './brain'
import { byLight, type Alert } from './sense'
import type { Rect } from './nav'
import { N } from './solids'

const SLICES = 48, STEPS = 6, TINT: Record<Alert, Color> = { calm: new Color('#e8f4ff'), suspicious: new Color('#ffc62e'), alert: new Color('#ff3b26'), lost: new Color('#b78cff') }
/** What a brain sees, laid on the ground: cut off where walls stand in the way, and filling up while it grows sure of somebody. Of those who see by light the inner part is what they see in the dark as well. */
export class Cones {
  private of = new Map<Brain, { mesh: Mesh<BufferGeometry, Shader>; far: Float32Array; at: number }>()
  constructor(readonly ai: Ai) {}
  frame(dt: number) {
    const g = this.ai.g; for (const b of this.of.keys()) if (!b.on || !b.o.cone) { const q = this.of.get(b)!; q.mesh.removeFromParent(); q.mesh.geometry.dispose(); this.of.delete(b) }
    for (const b of this.ai.brains) {
      if (!b.o.cone || !b.e.alive) continue
      let q = this.of.get(b); if (!q) { this.of.set(b, q = { mesh: this.make(), far: new Float32Array(SLICES + 1).fill(b.o.sight), at: b.e.id % 4 }); g.render.pipeline.late.add(q.mesh) }
      const e = b.e, o = e._ob, foot = o.position.y - (e._legs?.foot ?? 0), eye = foot + 1.1, x0 = o.position.x, z0 = o.position.z, half = Math.min(Math.PI, b.o.fov / 2), S = b.o.sight, d = o.getWorldDirection(_w), yaw = Math.atan2(d.x, d.z) + b.senses.turned
      // A few lines of sight each frame, so that many watchers stay cheap. Never while the world is changing under the rules' feet.
      if (!g.physics.dirty) for (let n = 0; n < 12; n++) { const i = q.at = (q.at + 1) % (SLICES + 1), a = yaw - half + i / SLICES * half * 2, h = g.physics.ray([x0, eye, z0], { x: Math.sin(a), y: 0, z: Math.cos(a) }, { max: S, ignore: e, tag: '\u0000none' }), f = h ? h.dist : S; q.far[i] = f }
      const p = q.mesh.geometry.attributes.position as Float32BufferAttribute, uv = q.mesh.geometry.attributes.uv as Float32BufferAttribute, T = g.terrainHeight; let n = 0
      for (let i = 0; i <= SLICES; i++) { const a = yaw - half + i / SLICES * half * 2, x = Math.sin(a), z = Math.cos(a), f = q.far[i]; for (let k = 0; k <= STEPS; k++) { const r = f * k / STEPS, X = x0 + x * r, Z = z0 + z * r; uv.setXY(n, r / S, i / SLICES); p.setXYZ(n++, X, (T ? T(X, Z) : foot) + 0.06, Z) } }
      p.needsUpdate = uv.needsUpdate = true; const u = (q.mesh.material as Shader).uniforms; u.uNear.value = b.o.shadows ? byLight(0.05) : 0; u.uDark.value = g.sky?.now.dark ?? 0; u.uColor.value.lerp(TINT[b.level], 1 - Math.exp(-9 * dt)); u.uSure.value = b.level === 'alert' ? 0 : Math.max(0, b.senses.sure); u.uAll.value = b.level === 'alert' ? 0.75 : 1; q.mesh.visible = e.visible && !(b.asleep > 0)
    }
  }
  private make() {
    const geo = new BufferGeometry(), n = (SLICES + 1) * (STEPS + 1), idx: number[] = []; geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2))
    for (let i = 0; i < SLICES; i++) for (let k = 0; k < STEPS; k++) { const a = i * (STEPS + 1) + k, b = a + STEPS + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) } geo.setIndex(idx)
    const m = new Mesh(geo, new Shader({ name: 'sight', transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { uColor: { value: TINT.calm.clone() }, uSure: { value: 0 }, uAll: { value: 1 }, uNear: { value: 0 }, uDark: { value: 0 } }, code: /* wgsl */`
#include globals
struct In { position: vec3f, uv: vec2f }
struct Vary { q: vec2f }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.q = in.uv; v.clip = g.viewProj * vec4f(in.position, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = v.q.x; let s = min(v.q.y, 1.0 - v.q.y) * r; let side = 1.0 - smoothstep(0.0, 0.012, s); let rim = smoothstep(0.975, 0.995, r); let sure = (1.0 - smoothstep(m.uSure - 0.01, m.uSure + 0.01, r)) * step(0.01, m.uSure);
  let far = smoothstep(m.uNear - 0.006, m.uNear + 0.006, r) * step(0.01, m.uNear); let fill = (0.26 - 0.17 * r) * (1.0 - 0.45 * far); let edge = (1.0 - smoothstep(0.0, 0.008, abs(r - m.uNear))) * step(0.01, m.uNear);
  let a = (fill + 0.3 * side * (1.0 - r * 0.6) + 0.28 * rim + 0.24 * sure + 0.12 * edge) * smoothstep(0.02, 0.06, r) * m.uAll * (1.0 - 0.42 * m.uDark); return vec4f(mix(m.uColor, vec3f(1.0, 0.62, 0.1), sure * 0.6) * (1.25 - 0.85 * m.uDark), a); // at night the eye is used to little light
}` }))
    m.frustumCulled = false; m.renderOrder = 3; m.name = 'sight'; return m
  }
  clear() { for (const q of this.of.values()) { q.mesh.removeFromParent(); q.mesh.geometry.dispose() } this.of.clear() }
}
const _w = new Vector3()

/** A question mark while somebody wonders, an exclamation mark when they have seen you. Over those who see by light it shows how sure they are: it comes small and pale, grows, and turns red. */
export class Signs {
  private of = new Map<Brain, { mesh: Mesh; level: Alert | 'dawns'; at: number; size: number }>(); private geo?: { ask: BufferGeometry; cry: BufferGeometry }
  constructor(readonly ai: Ai) {}
  frame(dt: number) {
    const g = this.ai.g; for (const [b, q] of this.of) if (!b.on || !b.o.signs) { q.mesh.removeFromParent(); this.of.delete(b) }
    for (const b of this.ai.brains) {
      if (!b.o.signs || !b.e.alive) continue
      const G = this.geo ??= glyphs(); let q = this.of.get(b); if (!q) { const m = new Mesh(G.ask, new MeshBasicMaterial({ fog: false })); m.name = 'sign'; Object.assign(m, { visible: false, rests: true }); g.scene.add(m); this.of.set(b, q = { mesh: m, level: 'calm', at: 0, size: 0 }) } if (!q.mesh.parent) g.scene.add(q.mesh)
      const sure = b.o.shadows ? Math.max(0, b.senses.sure) : 0, now = b.level === 'calm' && sure > 0.05 ? 'dawns' : b.level, tint = (q.mesh.material as MeshBasicMaterial).color
      if (now !== q.level) { const goes = q.level === 'dawns' && now === 'suspicious'; q.level = now; if (!goes) q.at = 0; q.mesh.geometry = now === 'alert' ? G.cry : G.ask; tint.copy(TINT[now === 'dawns' ? 'calm' : now]).multiplyScalar(1.5) }
      q.at += dt; const on = q.level !== 'calm' && !(q.level === 'alert' && q.at > 1.5) && b.e.visible && !(b.asleep > 0); q.mesh.visible = on; q.size = 0; if (!on) continue; if (b.o.shadows && now !== 'alert' && now !== 'lost') tint.copy(TINT.calm).lerp(TINT.suspicious, Math.min(1, sure * 3)).lerp(TINT.alert, Math.max(0, sure - 0.4) * 1.4).multiplyScalar(1.5)
      const o = b.e._ob, top = (b.e._legs ? b.e._legs.h - b.e._legs.foot : (b.e as any).height ?? 1.7) + 0.42, t = Math.min(1, q.at * 5.5), pop = t < 1 ? 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 : 1, gone = q.level === 'alert' ? Math.min(1, (1.5 - q.at) * 7) : 1
      q.mesh.position.set(o.position.x, o.position.y + top + Math.sin(q.at * 3) * 0.03, o.position.z); q.size = Math.max(0.001, pop * gone) * (now === 'dawns' ? 0.45 + 1.6 * Math.min(0.3, sure) : 1)
    }
  }
  /** Turns them to whoever looks now, and takes away the one that would fill the picture. */
  look(cam: Camera) { for (const { mesh: m, size } of this.of.values()) { if (!size) continue; const d = m.position.distanceTo(cam.position), near = clamp((d - 1.2) / 1.8); m.visible = near > 0; m.scale.setScalar(size * near * Math.max(0.85, d / 17)); m.quaternion.copy(cam.quaternion); m.updateMatrixWorld(true) } }
  clear() { for (const q of this.of.values()) q.mesh.removeFromParent(); this.of.clear() }
}
function glyphs() {
  const dot = () => new SphereGeometry(0.085, 14, 10).toNonIndexed(), up = (g: BufferGeometry, y: number, x = 0) => g.toNonIndexed().translate(x, y, 0)
  const cry = mergeGeometries([dot(), up(new CylinderGeometry(0.1, 0.055, 0.38, 14), 0.36), up(new SphereGeometry(0.1, 14, 8), 0.55), up(new SphereGeometry(0.055, 12, 8), 0.17)])!
  const ask = mergeGeometries([dot(), up(new CapsuleGeometry(0.055, 0.1, 4, 12), 0.24), up(new TorusGeometry(0.15, 0.055, 10, 24, Math.PI * 1.3).rotateZ(-Math.PI * 0.42), 0.48), up(new SphereGeometry(0.055, 12, 8), 0.605, -0.145 * 0.56)])!
  return { ask, cry }
}

export interface NavShowOptions {
  /** The ground that can be walked on. Default true. */
  map?: boolean
  /** The ways that walkers follow. Default true. */
  ways?: boolean
  /** What brains see, their state and mood. Default true. */
  minds?: boolean
}
const MOOD: Record<string, string> = { calm: '#7fd48a', suspicious: '#ffd04a', alert: '#ff5a48', lost: '#c08cff' }
/** Draws the map, the ways and the minds over the game. For looking at, not for players. */
export class Show {
  private mesh?: Mesh; private canvas?: HTMLCanvasElement; private at = -1; private o: NavShowOptions = {}; on = false
  constructor(readonly ai: Ai) {}
  set(v: boolean | NavShowOptions) { this.o = typeof v === 'object' ? check(v, 'NavShowOptions', 'g.nav.show') : {}; this.on = v !== false; this.at = -1; if (!this.on) this.clear() }
  clear() { this.mesh?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh = undefined; this.canvas?.remove(); this.canvas = undefined; this.at = -1 }
  frame() {
    if (!this.on) return
    const g = this.ai.g; if (this.o.map !== false && (this.at < 0 || Math.abs(g.time - this.at) > 0.5)) { this.at = g.time; this.map() }
    if (this.o.ways === false && this.o.minds === false) return
    const c = this.canvas ??= g.root.appendChild(Object.assign(document.createElement('canvas'), { style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4' })), w = g.render.width, h = g.render.height; if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    const x = c.getContext('2d')!; x.clearRect(0, 0, w, h); x.lineJoin = 'round'; x.font = '600 11px system-ui, sans-serif'; x.textAlign = 'center'; const p = new Vector3()
    const line = (pts: Vector3[], color: string, width: number, fill = false) => { x.beginPath(); let pen = false; for (const q of pts) { const s = g.render.toScreen(q); if (!s.front) { pen = false; continue } pen ? x.lineTo(s.x, s.y) : x.moveTo(s.x, s.y); pen = true } if (fill) { x.fillStyle = color; x.fill() } else { x.strokeStyle = color; x.lineWidth = width; x.stroke() } }
    if (this.o.ways !== false) for (const l of this.ai.crowd.legs) { if (!l.e.alive || !l.route) { if (l.order?.e && l.moving) line([l.e.pos.clone(), l.order.e.pos.clone()], '#ffffff55', 1.5); continue } const pts = [l.e.pos.clone().setY(l.e.pos.y - l.foot + 0.1), ...l.route.pts.slice(l.k).map((q) => q.clone().setY(q.y + 0.1))]; line(pts, '#0008', 4); line(pts, '#5fe1ff', 2); for (const q of pts.slice(1)) { const s = g.render.toScreen(q); if (s.front) { x.fillStyle = '#5fe1ff'; x.fillRect(s.x - 2.5, s.y - 2.5, 5, 5) } } }
    if (this.o.minds !== false) for (const b of this.ai.brains) {
      const e = b.e, S = b.senses.s, y = e.pos.y - (e._legs?.foot ?? 0) + 0.15, half = Math.min(Math.PI, S.fov / 2), col = MOOD[b.level]
      if (S.sight > 0 && S.sight < 60) { const fan = [new Vector3(e.pos.x, y, e.pos.z)]; for (let i = 0; i <= 18; i++) { const a = e.yaw - half + i / 18 * half * 2; fan.push(new Vector3(e.pos.x + Math.sin(a) * S.sight, y, e.pos.z + Math.cos(a) * S.sight)) } line([...fan, fan[0]], col + '18', 1, true); line([...fan, fan[0]], col + '66', 1) }
      if (b.target) line([p.copy(e.pos).setY(y + 1).clone(), b.last.clone().setY(b.last.y + 1)], b.sees ? '#ff5a48cc' : '#ff5a4855', 1.2)
      const s = g.render.toScreen(p.set(e.pos.x, y + (e._legs?.h ?? (e as any).height ?? 1.6) + 0.35, e.pos.z)); if (!s.front) continue
      const text = `${b.kind}: ${b.state}${b.busy ? ' *' : ''}`, tw = x.measureText(text).width + 10; x.fillStyle = '#10141ccc'; x.fillRect(s.x - tw / 2, s.y - 16, tw, 16); x.fillStyle = col; x.fillText(text, s.x, s.y - 4); if (b.senses.sure > 0 && b.senses.sure < 1) { x.fillStyle = '#ffd04a'; x.fillRect(s.x - tw / 2, s.y, tw * b.senses.sure, 2) }
    }
  }
  /** The walkable ground around the camera, one colour for each rectangle. Only what somebody here can get to, so that roofs and the tops of walls do not hide the rooms. */
  private map() {
    const ai = this.ai, g = ai.g, nav = ai.nav, count = new Map<any, number>(); for (const l of ai.crowd.legs) { const q = nav.layerFor(l.e); count.set(q, (count.get(q) ?? 0) + 1) }
    const L = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? nav.layer(), eye = g.camera.three.position, f = g.camera.three.getWorldDirection(new Vector3()), k = f.y < -0.05 ? Math.min(45, eye.y / -f.y) : 12, cx = eye.x + f.x * k, cz = eye.z + f.z * k, w = N * L.s, R = Math.min(4, Math.ceil(28 / w))
    const pos: number[] = [], col: number[] = [], c = new Color(), s = L.s, seen = new Set<Rect>(), list: Rect[] = [], add = (r: Rect) => { if (!seen.has(r) && Math.abs(r.p.ox - cx) < (R + 1) * w && Math.abs(r.p.oz - cz) < (R + 1) * w) { seen.add(r); list.push(r) } }
    const who = [...ai.crowd.legs.map((l) => l.e), ...g.players.map((q) => q.entity)].filter((e): e is Entity => !!e && e.alive), far = who.reduce((m, e) => Math.max(m, e._legs?.can.jump ?? 0), 0); for (const e of who) { const q = nav.spotAt(L, [e.pos.x, e.pos.y - (e._legs?.foot ?? 0) + 0.1, e.pos.z]); if (q) add(q.rect) }
    for (let i = 0; i < list.length && i < 8000; i++) { for (const e of nav.edgesOf(L, list[i])) add(e.to); if (nav.links.length || far) { nav.hopsNear(L, list[i], false); for (const h of list[i].hops!) if (h.link || h.gap <= far) add(h.to) } }
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const p = nav.patch(L, Math.floor(cx / w) + i, Math.floor(cz / w) + j)
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) for (let q = p.start[z * N + x]; q < p.start[z * N + x + 1]; q++) {
        const r = p.rects[p.rect[q]]; if (seen.size && !seen.has(r)) continue; const a = nav.areas[r.area], edge = x === r.i0 || x === r.i1 || z === r.j0 || z === r.j1; c.setHSL(((r.id * 0.381 + p.cx * 0.13 + p.cz * 0.29) % 1 + 1) % 1, 0.65, edge ? 0.3 : 0.48); if (a.block) c.set('#400'); else if (a.door) c.set('#fa0'); else if (a.cost > 1) c.lerp(_red, 0.5)
        const X = p.ox + x * s, Z = p.oz + z * s, Y = p.y[q] + 0.04, y = (dx: number, dz: number) => { const n1 = p.next[q * 4 + (dx ? 0 : 2)], n2 = p.next[q * 4 + (dz ? 1 : 3)]; let t = Y, n = 1; if (n1 !== 65535) { t += p.y[n1] + 0.04; n++ } if (n2 !== 65535) { t += p.y[n2] + 0.04; n++ } return Math.max(Y - 0.2, Math.min(Y + 0.2, t / n)) }
        const A = y(0, 0), B = y(0, 1), C = y(1, 1), D = y(1, 0); pos.push(X, A, Z, X, B, Z + s, X + s, C, Z + s, X, A, Z, X + s, C, Z + s, X + s, D, Z); for (let n = 0; n < 6; n++) col.push(c.r, c.g, c.b)
      }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(col, 3))
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geo } else { this.mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, fog: false })); this.mesh.frustumCulled = false; this.mesh.name = 'nav map' }
    g.render.pipeline.late.add(this.mesh)
  }
}
const _red = new Color('#c22')
