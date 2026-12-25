// What changes on a road while people drive on it: shortcuts, pads and ramps that open and shut by a rule of the game, with lamps and a barrier
// that say so; patches of ice, mud, oil and water; and gaps that have to be jumped.
import { Mesh, MeshStandardMaterial, Object3D } from 'three'
import type { Game } from '../../game'
import { guard } from '../../core/errors'
import { Rng } from '../../core/math'
import { lathe, plate, rbox, tube, type P3 } from '../../kit/garage/bodyshop'
import { strip, type Furniture } from './furniture'
import type { Line } from './line'

/** Something on the road that can be open or shut. */
export interface Way { /** Can it be used just now? */ open: boolean; /** The game opens and shuts it. */ rule?: boolean }
/** Asks the game on every step whether a way is open, and moves what shows it. */
export class Latch {
  /** 0 shut, 1 open, and on the way between them. */ k: number
  constructor(readonly way: Way, private rule: () => unknown, private o: { /** Once a step while it moves. */ step?: (k: number) => void; /** Once a picture. */ show?: (k: number) => void; /** May it shut now, or does somebody stand in it? */ clear?: () => boolean }) { this.k = way.open ? 1 : 0; o.step?.(this.k) }
  tick(dt: number) { let on = this.way.open; guard('open', () => { on = !!this.rule() }); if (on !== this.way.open && (on || !this.o.clear || this.o.clear())) this.way.open = on; const to = this.way.open ? 1 : 0; if (this.k !== to) { this.k += Math.sign(to - this.k) * Math.min(Math.abs(to - this.k), dt / 0.45); this.o.step?.(this.k) } }
  frame() { this.o.show?.(this.k) }
}

/** The mouth of a shortcut that is not always open: two lamps, a green arrow or a red cross, and a barrier between them. Gives back what moves it. */
export function mouth(g: Game, F: Furniture, at: (side: number) => { pos: { x: number; y: number; z: number }; yaw: number }, width: number) {
  const w = width / 2 + 0.8, sign = (go: boolean) => F.shape((s) => {
    s.put(tube([[0, 0, 0], [0, 2.7, 0]], 0.09, { seg: 8 }), 'dark'); s.put(rbox(0.42, 0.3, 0.42, 0.06), 'dark', { at: [0, 0.15, 0] }); s.put(rbox(1.3, 1.3, 0.16, 0.12, 3), 'dark', { at: [0, 3.2, 0] })
    for (const f of [0.1, -0.1]) if (go) for (const y of [-0.32, 0.08]) s.put(plate([[-0.42, y], [0, y + 0.36], [0.42, y], [0.42, y + 0.2], [0, y + 0.56], [-0.42, y + 0.2]].reverse() as [number, number][], 0.05, 0.01), { c: '#4dff86', r: 0.4, g: 3 }, { at: [0, 3.05, f] }); else for (const q of [0.785, -0.785]) s.put(rbox(1.1, 0.2, 0.05, 0.02), { c: '#ff3a2a', r: 0.4, g: 3 }, { at: [0, 3.2, f], rot: [0, 0, q] })
  }, 0.9), A = sign(true), B = sign(false), green: Object3D[] = [], red: Object3D[] = []
  for (const m of [-1, 1]) { const p = at(m * w), spot = { x: p.pos.x, y: p.pos.y - 0.1, z: p.pos.z, yaw: p.yaw }; green.push(F.one(A, spot)); red.push(F.one(B, spot)) }
  // The barrier turns up at its left end.
  const l = at(-w), pole = new Object3D(); pole.position.set(l.pos.x, l.pos.y + 0.95, l.pos.z); pole.rotation.set(0, l.yaw, 0, 'YXZ'); const n = Math.max(4, Math.round(w * 2 / 0.7)), long = w * 2 - 0.3, bar = new Mesh(F.shape((s) => { for (let k = 0; k < n; k++) s.put(lathe([[0.075, -long / n / 2], [0.075, long / n / 2]], 10), k % 2 ? 'white' : { c: '#e5262b', r: 0.45 }, { at: [-(k + 0.5) * long / n - 0.1, 0, 0], rot: [0, Math.PI / 2, 0] }); s.put(rbox(0.5, 0.42, 0.3, 0.06), 'dark', { at: [0.2, 0, 0] }) }), F.mat()); bar.castShadow = true; bar.userData.noCollide = true; pole.add(bar); F.root.add(pole)
  const R = g.physics.R, m = at(0), body = g.physics.addWorld(R.ColliderDesc.cuboid(w, 0.8, 0.14).setTranslation(m.pos.x, m.pos.y + 0.7, m.pos.z).setRotation({ x: 0, y: Math.sin(m.yaw / 2), z: 0, w: Math.cos(m.yaw / 2) })); body.setFriction(0)
  return {
    step: (k: number) => { body.setEnabled(k < 0.35) }, show: (k: number) => { pole.rotation.z = -k * 1.42; for (const o of green) o.visible = k > 0.5; for (const o of red) o.visible = k <= 0.5 },
    clear: () => g.vehicles.every((v) => (v.pos.x - m.pos.x) ** 2 + (v.pos.z - m.pos.z) ** 2 > (w + v.half.z) ** 2),
  }
}

export type ZoneKind = 'ice' | 'mud' | 'oil' | 'water'
/** What each patch looks like, and on which key of SURFACES it drives. */
export const ZONES: Record<ZoneKind, { on: string; color: string; rough: number; metal: number; clear: number }> = {
  ice: { on: 'ice', color: '#bfe8ff', rough: 0.06, metal: 0, clear: 0.78 }, mud: { on: 'mud', color: '#4b3220', rough: 0.62, metal: 0, clear: 0.97 }, oil: { on: 'oil', color: '#0d0b12', rough: 0.08, metal: 0.5, clear: 0.93 }, water: { on: 'water', color: '#3f86ad', rough: 0.04, metal: 0, clear: 0.62 },
}
/** A patch on the road with a ragged edge: rows of points along it. */
export function patch(kind: ZoneKind, length: number, width: number, seed: number, at: (along: number, across: number) => P3): Mesh {
  const Z = ZONES[kind], n = Math.max(8, Math.round(length / 0.8)), rng = new Rng(`patch/${seed}`), a = [rng.range(0, 9), rng.range(0, 9)], C = 6, rows: P3[][] = []
  for (let r = 0; r <= n; r++) { const f = r / n * 2 - 1, round = Math.sqrt(Math.max(0, 1 - Math.abs(f) ** 5)), row: P3[] = []; for (let c = 0; c <= C; c++) { const u = c / C * 2 - 1, k = round * (0.9 + 0.1 * Math.sin(r * 0.9 + a[u < 0 ? 0 : 1]) * Math.sin(r * 0.37 + a[u < 0 ? 1 : 0])); row.push(at(r / n * length, u * k * width / 2)) } rows.push(row.reverse()) }
  const m = new Mesh(strip(rows), new MeshStandardMaterial({ color: Z.color, roughness: Z.rough, metalness: Z.metal, transparent: Z.clear < 1, opacity: Z.clear, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.renderOrder = 1; m.receiveShadow = true; m.userData.noCollide = true; m.name = 'patch'; return m
}

/** Where the road ends and where it goes on: a striped beam across it, so that a gap is seen from far away. */
export function brink(F: Furniture, width: number) { const n = Math.max(6, Math.round(width / 0.9)); return F.shape((s) => { s.put(rbox(width + 0.6, 0.62, 0.5, 0.06, 2), { c: F.style.deck, r: 0.85 }, { at: [0, -0.33, 0] }); for (let k = 0; k < n; k++) s.put(rbox(width / n * 0.96, 0.12, 0.54, 0.02), k % 2 ? 'white' : F.style.glow ? 'glow' : 'paint', { at: [(k - (n - 1) / 2) * width / n, -0.02, 0] }) }) }
/** Samples of a line that lie inside a stretch of it. */
export const within = (L: Line, s: number, length: number): number[] => { const a = Math.round(s / L.step), n = Math.max(2, Math.round(length / L.step)), out: number[] = []; for (let k = 0; k <= n; k++) { const i = a + k; if (L.closed) out.push((i % L.n + L.n) % L.n); else if (i > 0 && i < L.n) out.push(i) } return out }
