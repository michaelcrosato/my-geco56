// A map of whatever stands in a scene, for places without a landscape: arenas, towns of one's own, dungeons made of boxes. What is solid is drawn as a plan at once, floors light and walls dark; a moment later a picture taken from
// straight above lies under it. Where there is a ceiling both are cut open at the height of a head.
import { Box3, OrthographicCamera, Quaternion, Vector3, type Object3D } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { lend } from '../gpu/globals'
import type { WorldMap } from './map'

/** Dots along its longer side, and metres beyond what stands there. */ const DOTS = 1024, RIM = 3, /** A larger place is shown around whoever plays. */ MOST = 900
/** Something solid that stands still. */
export interface Solid { x: number; y: number; z: number; /** Its outline seen from above, and between which heights it stands. */ path: [number, number][]; low: number; high: number; wide: number }
const _q = new Quaternion(), _v = new Vector3()
/** All that stands still and is solid. */
export function solids(g: Game): Solid[] {
  const out: Solid[] = [], P = g.physics; if (!P?.world) return out; P.world.forEachCollider((c) => {
    const e = P.owners.get(c.handle); if (e && (e.actor || e.body?.kind !== 'static') || c.isSensor?.()) return; const s = c.shape as any, t = c.translation(), r = c.rotation(); if (t.y < -5000) return; _q.set(r.x, r.y, r.z, r.w); const pts: Vector3[] = [], put = (x: number, y: number, z: number) => pts.push(new Vector3(x, y, z).applyQuaternion(_q).add(_v.set(t.x, t.y, t.z)))
    if (s.halfExtents) { const h = s.halfExtents; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) put(a * h.x, b * h.y, d * h.z) } else if (s.radius) { const y = (s.halfHeight ?? 0) + (s.type === P.R.ShapeType.Cylinder || s.type === P.R.ShapeType.Cone ? 0 : s.radius); for (let i = 0; i < 12; i++) for (const b of [-1, 1]) put(Math.cos(i * 0.5236) * s.radius, b * y, Math.sin(i * 0.5236) * s.radius) }
    else if (s.vertices) { const v = s.vertices as Float32Array, n = Math.max(1, Math.ceil(v.length / 3 / 2000)); for (let i = 0; i + 2 < v.length; i += 3 * n) put(v[i], v[i + 1], v[i + 2]) } else return
    let low = Infinity, high = -Infinity; for (const p of pts) { low = Math.min(low, p.y); high = Math.max(high, p.y) } const path = hull(pts.map((p) => [p.x, p.z])); let wide = 0; for (const [a, b] of path) wide = Math.max(wide, Math.hypot(a - path[0][0], b - path[0][1])); out.push({ x: t.x, y: t.y, z: t.z, path, low, high, wide })
  }); return out
}
/** The outline round some points. */
function hull(p: [number, number][]): [number, number][] { const s = p.sort((a, b) => a[0] - b[0] || a[1] - b[1]), out: [number, number][] = []; for (const l of [s, s.slice().reverse()]) { const n = out.length; for (const q of l) { while (out.length > n + 1) { const a = out[out.length - 2], b = out[out.length - 1]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-9) break; out.pop() } out.push(q) } out.pop() } return out }

/** The map of a scene, taken anew when much of what stands there has changed. */
export class Above {
  readonly map: WorldMap; private count = -1; private at = -1e9; private shot = -1e9; private busy = false; private photo?: HTMLCanvasElement; private all: Solid[] = []; private cut = Infinity
  constructor(readonly g: Game, private area?: [number, number, number, number]) { const c = document.createElement('canvas'); c.width = c.height = 16; this.map = { image: c, canvas: c, x: 0, z: 0, w: 1, h: 1, bounds: [0, 0, 1, 1], turn: 0 } }
  /** The map as things stand now; nothing while nothing stands there. */
  look(): WorldMap | undefined {
    const { time } = this.g; if (time - this.at > 1 || time < this.at) { this.at = time; const n = still(this.g); if (this.count < 0 || Math.abs(n - this.count) > Math.max(1, this.count * 0.03) && time - this.shot > 3) { this.count = n; this.shot = time; this.plan(); if (this.all.length) this.shoot() } }
    return this.all.length ? this.map : undefined
  }
  private plan() {
    const { g, map: m } = this, all = this.all = solids(g), box = new Box3(), me = g.player?.entity?.place ?? new Vector3(); if (this.area) { const [a, b, c, d] = this.area; box.min.set(a, 0, b); box.max.set(c, 0, d) } else { for (const s of all) if (s.wide < 4000) for (const [x, z] of s.path) { _v.set(x, 0, z); box.expandByPoint(_v) } if (box.isEmpty()) box.set(new Vector3(-20, 0, -20), new Vector3(20, 0, 20)); box.expandByScalar(RIM); for (const k of ['x', 'z'] as const) if (box.max[k] - box.min[k] > MOST) { box.min[k] = Math.max(box.min[k], me[k] - MOST / 2); box.max[k] = Math.min(box.max[k], me[k] + MOST / 2) } }
    const w = box.max.x - box.min.x, h = box.max.z - box.min.z, k = DOTS / Math.max(w, h), c = m.canvas; c.width = Math.round(w * k); c.height = Math.round(h * k); Object.assign(m, { x: box.min.x, z: box.min.z, w, h, bounds: [box.min.x, box.min.z, box.max.x, box.max.z] })
    // Is there something over people's heads?
    const spots = [me, ...g.entities.filter((e) => e.actor || e.tags.has('pickup')).slice(0, 14).map((e) => e.place)], under = spots.filter((p) => all.some((s) => s.low > p.y + 1.7 && s.low < p.y + 14 && s.wide > 2 && within(s.path, p.x, p.z))); this.cut = under.length * 2 > spots.length ? me.y + 1.9 : Infinity; this.photo = undefined; this.draw()
  }
  private draw() {
    const { map: m, cut, photo, all } = this, x = m.canvas.getContext('2d')!, k = m.canvas.width / m.w, inside = cut < Infinity; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, m.canvas.width, m.canvas.height); if (photo) x.drawImage(photo, 0, 0, m.canvas.width, m.canvas.height); x.setTransform(k, 0, 0, k, -m.x * k, -m.z * k)
    const shape = (s: Solid) => { x.beginPath(); s.path.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath() }, floor = inside ? cut - 1.9 : 0, tall = all.map((s) => s.high).sort((a, b) => a - b)[all.length >> 1] ?? 0
    if (!photo) for (const s of [...all].sort((a, b) => a.high - b.high)) if (!inside || s.high < cut - 0.8) { shape(s); const v = 150 + Math.max(-40, Math.min(70, (s.high - (inside ? floor : tall)) * 9)); x.fillStyle = `rgb(${v | 0},${v * 0.95 | 0},${v * 0.86 | 0})`; x.fill() }
    for (const s of all) if (inside ? s.low < cut - 0.5 && s.high > cut - 0.3 && s.high - s.low > 0.6 : !photo && s.high - s.low > 1.2 && s.wide < 60) { shape(s); x.fillStyle = inside ? '#26221d' : 'rgba(56,48,40,.9)'; x.fill(); x.lineWidth = 1.5 / k; x.strokeStyle = inside ? '#8d8371' : 'rgba(20,16,12,.8)'; x.stroke() } m.turn++
  }
  /** A picture from straight above, as soon as the card can take one. */
  private shoot() {
    const { g, map: m } = this, { pipeline, gpu } = g.render; if (this.busy || g.render.off || !g.scene.children.length) return; const c = m.canvas, sheet = gpu.pictures.sheet('from above', c.width, c.height, 'rgba8unorm-srgb'), depth = gpu.pictures.sheet('depth from above', c.width, c.height, 'depth32float'), high = Math.max(20, ...this.all.map((s) => s.high)) + 5, top = Math.min(high, this.cut)
    const cam = new OrthographicCamera(-m.w / 2, m.w / 2, m.h / 2, -m.h / 2, 0.01, top + 400); cam.position.set(m.x + m.w / 2, top, m.z + m.h / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, top - 1, cam.position.z); cam.updateMatrixWorld()
    const moves = new Set<Object3D>(); for (const e of g.entities as (Entity & { player?: unknown })[]) if (e.actor || e.player || e.body?.kind === 'dynamic' || e.tags.has('vehicle')) e.object.traverse((o) => { moves.add(o) }); let tries = 0; this.busy = true
    const take = () => {
      const done = () => { sheet.dispose(); depth.dispose(); this.busy = false }; if (g.render.off || tries++ > 40) return done(); const back = lend({ gFog: [0, 0.008, 0, 0], gFogMix: [0, 1e6, 0, 0.25], gSunDir: [-0.42, 0.82, -0.42], gSunColor: [1.5, 1.46, 1.36], gHemiSky: [0.62, 0.66, 0.74], gHemiGround: [0.4, 0.38, 0.34] }); let ok = false
      try { ok = pipeline.picture(g.scene, cam, { w: c.width, h: c.height, colors: [sheet.faces[0]], fine: [], depth: depth.faces[0], formats: [sheet.made], depthFormat: depth.made, samples: 1 }, { later: true, clear: [0, 0, 0, 0], want: (o) => !moves.has(o) && o.renderOrder < 40 /* neither the sky nor sparks */ }) } finally { back() }
      if (!ok) return void g.ui.later(0.25, take) /* also while the game is paused, for whoever looks at the map */; g.assets.expect(gpu.pictures.read(sheet.tex).then((px) => { const p = this.photo = document.createElement('canvas'); p.width = c.width; p.height = c.height; p.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), c.width, c.height), 0, 0); this.draw(); done() }, done))
    }; g.render.soon(null, take)
  }
}
/** How many things stand still: when that changes the map is out of date. */
const still = (g: Game) => { let n = 0; if (g.physics) for (const b of g.physics.bodies) if (b.kind === 'static') n++; return n }
const within = (p: [number, number][], x: number, z: number) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on }
