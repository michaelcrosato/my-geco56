// What changes on a road while people drive on it: shortcuts, pads and ramps that open and shut by a rule of the game, with lamps and a barrier
// that say so; patches of ice, mud, oil and water; and gaps that have to be jumped.
import { BufferAttribute, Mesh, MeshStandardMaterial, Object3D } from 'three'
import type { Game } from '../../game'
import { guard } from '../../core/errors'
import { hook, type Hook } from '../../gpu/shader'
import { egg, plate, rbox, tube, type P3 } from '../../kit/garage/bodyshop'
import { strip, type Furniture } from './furniture'
import type { Line } from './line'
import { surfaceNoise } from './road'

/** Something on the road that can be open or shut. */
export interface Way { /** Can it be used just now? */ open: boolean; /** The game opens and shuts it. */ rule?: boolean }
/** Asks the game on every step whether a way is open, and moves what shows it. */
export class Latch {
  /** 0 shut, 1 open, and on the way between them. */ k: number
  constructor(readonly way: Way, private rule: () => unknown, private o: { /** Once a step while it moves. */ step?: (k: number) => void; /** Once a picture. */ show?: (k: number) => void; /** May it shut now, or does somebody stand in it? */ clear?: () => boolean }) { this.k = way.open ? 1 : 0; o.step?.(this.k) }
  tick(dt: number) { let on = this.way.open; guard('open', () => { on = !!this.rule() }); if (on !== this.way.open && (on || !this.o.clear || this.o.clear())) this.way.open = on; const to = this.way.open ? 1 : 0; if (this.k !== to) { this.k += Math.sign(to - this.k) * Math.min(Math.abs(to - this.k), dt / 0.45); this.o.step?.(this.k) } }
  frame() { this.o.show?.(this.k) }
}

/** The mouth of a shortcut that is not always open: two signs, green arrows or a red cross, and a barrier of two arms between them. Gives back what moves it. */
export function mouth(g: Game, F: Furniture, at: (side: number) => { pos: { x: number; y: number; z: number }; yaw: number }, width: number) {
  const w = width / 2 + 0.8, sign = (go: boolean) => F.shape((s) => {
    s.put(tube([[0, 0, 0], [0, 2.5, 0]], 0.1, { seg: 8 }), 'dark'); s.put(rbox(0.5, 0.3, 0.5, 0.06), 'dark', { at: [0, 0.15, 0] }); s.put(rbox(1.9, 1.9, 0.18, 0.16, 3), 'dark', { at: [0, 3.3, 0] })
    for (const f of [0.1, -0.1]) if (go) for (const y of [-0.56, 0.06]) s.put(plate([[-0.62, y], [0, y + 0.52], [0.62, y], [0.62, y + 0.3], [0, y + 0.82], [-0.62, y + 0.3]].reverse() as [number, number][], 0.05, 0.01), { c: '#4dff86', r: 0.4, g: 3 }, { at: [0, 3.2, f] }); else for (const q of [0.785, -0.785]) s.put(rbox(1.7, 0.32, 0.05, 0.02), { c: '#ff3a2a', r: 0.4, g: 3 }, { at: [0, 3.3, f], rot: [0, 0, q] })
  }, 0.9), A = sign(true), B = sign(false), green: Object3D[] = [], red: Object3D[] = [], arms: Object3D[] = [], n = Math.max(3, Math.round(w / 0.8)), long = w - 0.25
  const arm = F.shape((s) => { for (let k = 0; k < n; k++) s.put(rbox(long / n, 0.34, 0.09, 0.02), k % 2 ? 'white' : { c: '#e5262b', r: 0.45 }, { at: [(k + 0.5) * long / n + 0.1, 0, 0] }); s.put(rbox(0.5, 0.5, 0.34, 0.06), 'dark', { at: [-0.12, 0, 0] }) })
  for (const m of [-1, 1]) {
    const { pos: p, yaw } = at(m * w), spot = { x: p.x, y: p.y - 0.1, z: p.z, yaw }; green.push(F.one(A, spot)); red.push(F.one(B, spot))
    const a = F.one(arm, { x: p.x, y: p.y + 0.95, z: p.z, yaw: 0 }); a.rotation.set(0, yaw + (m < 0 ? Math.PI : 0), 0, 'YXZ'); arms.push(a)
  }
  const R = g.physics.R, m = at(0), body = g.physics.addWorld(R.ColliderDesc.cuboid(w, 0.8, 0.14).setTranslation(m.pos.x, m.pos.y + 0.7, m.pos.z).setRotation({ x: 0, y: Math.sin(m.yaw / 2), z: 0, w: Math.cos(m.yaw / 2) })); body.setFriction(0)
  return {
    step: (k: number) => { body.setEnabled(k < 0.35) }, show: (k: number) => { for (const a of arms) a.rotation.z = k * 1.42; for (const o of green) o.visible = k > 0.5; for (const o of red) o.visible = k <= 0.5 },
    clear: () => g.vehicles.every((v) => (v.pos.x - m.pos.x) ** 2 + (v.pos.z - m.pos.z) ** 2 > (w + v.half.z) ** 2),
  }
}

export type ZoneKind = 'ice' | 'mud' | 'oil' | 'water'
/** The kinds of patches, by the number the shader knows them by. Each drives like the surface of its name. */
export const ZONES: Record<ZoneKind, number> = { ice: 0, mud: 1, oil: 2, water: 3 }
/** What a patch is made of. v.pool: metres from its edge inwards, metres along the road, metres across. */
const POOL = /* wgsl */`
  let q = v.at.xz; let n0 = lie(q * 0.045); let n1 = lie(q * 0.17 + 0.37); let n2 = lie(q * 0.62); let n3 = lie(q * 2.1);
  let rim = v.pool.x - 0.35 + (n1.r - 0.5) * 1.1 + (n2.r - 0.5) * 0.6; let soft = max(fwidth(rim), 0.03); var high = 0.0; var steep = 0.0; var tint = vec3f(0.3, 0.75, 1.0);
#if KIND == 0
  // Ice: deep and clear in places, white with frost at its edge and where it is cracked.
  let cracks = smoothstep(0.07, 0.0, lie(q * 0.05 + n1.rg * 0.03).b) + 0.5 * smoothstep(0.05, 0.0, n1.b); let frost = max(smoothstep(0.52, 0.8, n0.a + n2.r * 0.22), smoothstep(0.75, 0.1, rim));
  s.albedo = mix(mix(vec3f(0.1, 0.3, 0.44), vec3f(0.42, 0.68, 0.82), n1.r), vec3f(0.88, 0.95, 1.0), saturate(frost * 0.75 + cracks * 0.65)); s.rough = mix(0.05, 0.5, saturate(frost * 0.8 + cracks * 0.4)); high = cracks * 0.35 + frost * 0.5 + n2.r * 0.2; steep = 0.03; s.alpha = smoothstep(0.0, soft + 0.06, rim) * 0.97;
#elif KIND == 1
  // Mud: ruts along the road, water in the low places.
  let rut = 0.5 + 0.5 * sin(v.pool.z * 4.4 + n1.r * 2.6); let lumps = n1.a * 0.8 + n2.r * 0.75 + n3.r * 0.22 + rut * 0.42; let wet = 1.0 - smoothstep(0.78, 0.98, lumps);
  s.albedo = mix(vec3f(0.05, 0.026, 0.012), mix(vec3f(0.115, 0.062, 0.03), vec3f(0.23, 0.14, 0.075), smoothstep(1.1, 1.8, lumps)), 1.0 - wet * 0.8) * (0.84 + n3.g * 0.32); s.rough = mix(0.6, 0.06, wet); high = max(lumps, 0.92) * 1.5; steep = 0.085; s.alpha = smoothstep(0.0, soft + 0.16, rim); tint = vec3f(0.75, 0.4, 0.14);
#elif KIND == 2
  // Oil: black and wet, with the colours of a thin film in veins that change with the eye.
  let t = n0.r * 3.0 + n1.r * 1.1 + (1.0 - saturate(dot(spot.view, flat))) * 1.2; let film = 0.5 + 0.5 * cos(6.2832 * (t * vec3f(1.0, 1.16, 1.36) + vec3f(0.0, 0.33, 0.62))); let vein = smoothstep(0.42, 0.62, n1.a) * smoothstep(0.86, 0.66, n1.a);
  s.albedo = mix(vec3f(0.008, 0.007, 0.01), film * film * 0.34, vein * 0.85); s.rough = 0.12 + n2.r * 0.08; s.env *= 0.4 /* black from any side, and no second puddle of water */; high = n0.r * 0.6 + n1.r * 0.25; steep = 0.03; s.alpha = smoothstep(0.0, soft + 0.02, rim) * 0.97; tint = vec3f(0.62, 0.3, 1.0);
#else
  // Water: a puddle that shivers, and a wet edge around it.
  let t = g.time * 0.05; high = lie(q * 0.32 + vec2f(t, t * 0.6)).r + lie(q * 0.55 - vec2f(t * 0.8, t)).a * 0.6; steep = 0.035 * smoothstep(0.0, 0.5, rim);
  let deep = smoothstep(0.0, 0.9, rim); s.albedo = mix(vec3f(0.05, 0.045, 0.04), vec3f(0.03, 0.1, 0.14), deep); s.rough = mix(0.32, 0.035, smoothstep(0.0, 0.15, rim)); s.alpha = smoothstep(-0.35, 0.12, rim) * mix(0.5, 0.82, deep);
#endif
  if (s.alpha < 0.01) { discard; } let away = length(g.eye - v.at);
  // By night it is lit like the road before the driver, and its edge throws light back.
  let night = 1.0 - smoothstep(0.5, 2.0, max(g.sunColor.r, g.sunColor.g)); s.glow += (s.albedo * exp(-away * 0.016) * 0.4 + tint * exp(-pow2((rim - 0.14) / (0.08 + soft))) * 0.55) * night;
  s.normal = raised(s.normal, flat, ax, ay, vec2f(dpdxFine(high), dpdyFine(high) * $UP) * steep / (1.0 + away * 0.06));`
const hooks: Partial<Record<ZoneKind, Hook>> = {}
/** A patch on the road, in rows of points that follow it. Its ragged edge is drawn by the shader. */
export function patch(kind: ZoneKind, length: number, width: number, at: (along: number, across: number) => P3): Mesh {
  const n = Math.max(4, Math.round(length / 0.8)), C = 8, R = Math.min(length, width) * 0.45, rows: P3[][] = [], pool: number[] = []
  for (let r = 0; r <= n; r++) { const l = r / n * length, row: P3[] = []; for (let c = C; c >= 0; c--) { const w = (c / C - 0.5) * width, x = Math.max(0, R - (width / 2 - Math.abs(w))), y = Math.max(0, R - Math.min(l, length - l)); row.push(at(l, w)); pool.push(x || y ? R - Math.hypot(x, y) : Math.min(width / 2 - Math.abs(w), l, length - l), l, w) } rows.push(row) }
  const geo = strip(rows); geo.setAttribute('aPool', new BufferAttribute(new Float32Array(pool), 3)); const mat = hook(new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), hooks[kind] ??= { name: `patch ${kind}`, uniforms: { pNoise: { value: surfaceNoise() } }, flags: { KIND: ZONES[kind] }, attrs: 'aPool: vec3f', vary: 'pool: vec3f', vertex: 'v.pool = in.aPool;', defs: 'fn lie(q: vec2f) -> vec4f { return textureSample(pNoise, pNoiseS, q); }', surface: POOL })
  mat.name = 'patch'; const m = new Mesh(geo, mat); m.renderOrder = 1; m.receiveShadow = true; m.userData.noCollide = true; m.name = 'patch'; return m
}

/** A pad that is off keeps its arrows, grey and still. */
export const padOff = () => hook(new MeshStandardMaterial({ roughness: 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), {
  name: 'pad off', vary: 'lane: vec2f', vertex: 'v.lane = uv;',
  surface: 'let x = abs(v.lane.x - 0.5) * 2.0; let e = fwidth(v.lane.x) * 2.0 + 0.01; let run = fract(v.lane.y * 4.0 + x * 0.55); let on = max(smoothstep(0.0, 0.06, run) * (1.0 - smoothstep(0.5, 0.56, run)), smoothstep(0.86 - e, 0.86, x)); s.albedo = mix(vec3f(0.025), vec3f(0.1, 0.105, 0.115), on); s.alpha = 0.92 * (1.0 - smoothstep(0.98 - e, 0.98, x));',
})

/** Where the road ends and where it goes on: a striped beam across it and a striped post at each side, so that a gap is seen from far away. */
export function brink(F: Furniture, width: number) {
  const n = Math.max(6, Math.round(width / 0.9)); return F.shape((s) => {
    s.put(rbox(width + 0.6, 0.62, 0.5, 0.06, 2), { c: F.style.deck, r: 0.85 }, { at: [0, -0.33, 0] }); for (let k = 0; k < n; k++) s.put(rbox(width / n * 0.96, 0.12, 0.54, 0.02), k % 2 ? 'white' : F.style.glow ? 'glow' : 'paint', { at: [(k - (n - 1) / 2) * width / n, -0.02, 0] })
    for (const m of [-1, 1]) { const x = m * (width / 2 + 0.3); for (let k = 0; k < 7; k++) s.put(tube([[x, k * 0.5 - 0.3, 0], [x, k * 0.5 + 0.2, 0]], 0.13, { seg: 10, open: true }), k % 2 ? 'white' : { c: '#e5262b', r: 0.45 }); s.put(egg(0.2, 0.2, 0.2, { seg: 12 }), { c: '#ff4a2a', r: 0.4, g: 2.4 }, { at: [x, 3.3, 0] }) }
  })
}
/** Samples of a line that lie inside a stretch of it. */
export const within = (L: Line, s: number, length: number): number[] => { const a = Math.round(s / L.step), n = Math.max(2, Math.round(length / L.step)), out: number[] = []; for (let k = 0; k <= n; k++) { const i = a + k; if (L.closed) out.push((i % L.n + L.n) % L.n); else if (i > 0 && i < L.n) out.push(i) } return out }
