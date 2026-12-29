// The realistic vehicles of the library: one mesh with bones for each, lacquer of any colour, wear and fire by a number, lamps that light.
import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, Object3D, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { fail, suggest } from '../../core/errors'
import { toColor, type Tint } from '../../core/math'
import type { ModelData } from '../../core/assets'
import { standing, type Entity } from '../../core/entity'
import type { Lamp } from '../../render/renderer'
import { GLOBALS } from '../../gpu/globals'
import { hook, Shader, type Hook } from '../../gpu/shader'
import { worldNoise } from '../../world/bake'
import { Prop, type PropOptions } from '../../world/props'
import type { Part } from '../../render/batch'
import { EDGE, LIGHT } from './bodyshop'
import type { VehicleRig } from './model'

/** Which lamps of a vehicle are on. */
export interface MotorLights {
  /** Head lamps, with their beams. */
  head?: boolean
  /** Red ones at the back, and the ones on the number plate and dashboard. */
  tail?: boolean
  brake?: boolean
  /** Indicators. */
  left?: boolean
  right?: boolean
  /** Both indicators at once. */
  hazard?: boolean
  /** White ones for going backwards. */
  back?: boolean
  /** Turning lights of police, ambulance and tractors. */
  alarm?: boolean
  /** Search lights on the roof or on a mast. */
  work?: boolean
}
/** Lamps by number, as pipeline/motors/fit.mjs writes them. */
/** So many blows are seen on one vehicle; a new one takes the place of the lightest. */ export const DENTS = 6
export const LAMPS = { head: 1, tail: 2, brake: 3, left: 4, right: 5, back: 6, blue: 7, red: 8, dash: 9, work: 10, sign: 11 } as const, COUNT = 16
export interface MotorMeta { kind: string; sound?: string; tune?: Record<string, number>; lamps: Partial<Record<keyof typeof LAMPS, [number, number, number][]>>; steer?: { at: [number, number, number]; tilt: number }; seat?: [number, number, number]; eye?: [number, number, number]; pose?: string; hinges: Record<string, ['x' | 'y' | 'z', number]>; exhaust?: [number, number, number]; boxes: [number, number, number, number, number, number][]; spin?: { part: string; axis: 'x' | 'y' | 'z'; speed: number }[]; wash?: number; alarm?: string }

export interface Shape { solid: BufferGeometry[]; glass: BufferGeometry[]; bones: { name: string; at: Vector3; parent?: string }[]; meta: MotorMeta; size: Vector3 }
const shapes = new WeakMap<ModelData, Shape>()
/** Joins the parts of a library vehicle into one mesh with bones for the body and one for its glass. */
export function shapeOf(md: ModelData): Shape {
  let s = shapes.get(md); if (s) return s
  const root = md.root, meta = md.meta.motor as MotorMeta; root.updateMatrixWorld(true); const bones: Shape['bones'] = [{ name: 'body', at: new Vector3() }], parts: string[] = md.meta.parts ?? []
  for (const p of parts) { const o = root.getObjectByName(p)!, up = o.parent && parts.includes(o.parent.name) ? o.parent.name : /^(wheel|track)/.test(p) ? undefined : 'body'; bones.push({ name: p, at: o.getWorldPosition(new Vector3()), parent: up }) }
  const made: Record<string, BufferGeometry[]> = {}
  for (const kind of ['solid', 'glass']) {
    const list: { m: Mesh; bone: number; lods: (BufferGeometry | undefined)[] }[] = []; root.traverse((o) => { const m = o as Mesh; if (!m.isMesh || /_lod\d$/.test(m.name) || (m.material as Material).name.replace(/ both$/, '') !== `motors/${kind}`) return; list.push({ m, bone: Math.max(0, bones.findIndex((b) => b.name === m.parent!.name)), lods: [1, 2].map((k) => (root.getObjectByName(`${m.name}_lod${k}`) as Mesh | undefined)?.geometry) }) })
    let n = 0; for (const x of list) n += x.m.geometry.attributes.position.count
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx: number[][] = [[], [], []], v = new Vector3(); let at = 0
    for (const { m, bone, lods } of list) {
      const a = m.geometry.attributes, c = a.position.count; for (let i = 0; i < c; i++) { const k = at + i; v.fromBufferAttribute(a.position as any, i).applyMatrix4(m.matrixWorld).toArray(pos, k * 3); v.fromBufferAttribute(a.normal as any, i).normalize().toArray(nor, k * 3); uv[k * 2] = a.uv.getX(i); uv[k * 2 + 1] = a.uv.getY(i); if (a.color) { col[k * 4] = a.color.getX(i) * 255.5; col[k * 4 + 1] = a.color.getY(i) * 255.5; col[k * 4 + 2] = a.color.getZ(i) * 255.5 } else col[k * 4] = 255; col[k * 4 + 3] = bone; si[k * 4] = bone; sw[k * 4] = 255 }
      ;[m.geometry, ...lods].forEach((g, l) => { const ix = g?.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const [p, q, r] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (p !== q && q !== r) idx[l].push(p + at, q + at, r + at) } }); at += c
    }
    const attr = { position: new BufferAttribute(pos, 3), normal: new BufferAttribute(nor, 3), uv: new BufferAttribute(uv, 2), color: new BufferAttribute(col, 4, true), skinIndex: new BufferAttribute(si, 4), skinWeight: new BufferAttribute(sw, 4, true) }
    made[kind] = idx.map((ix) => { const g = new BufferGeometry(); for (const [k, a] of Object.entries(attr)) g.setAttribute(k, a); g.setIndex(n < 65536 ? new BufferAttribute(Uint16Array.from(ix), 1) : new BufferAttribute(Uint32Array.from(ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g })
  }
  shapes.set(md, s = { solid: made.solid, glass: made.glass, bones, meta, size: new Vector3(...md.meta.size!) }); return s
}

// ---- its surface
/** What body and glass share. The corners bring color: light that gets there, which lamp it is, how much an edge is worn, which bone. It has bones, but is nobody: black stays black at night. */
const SHEET: Hook = {
  name: 'motor', alike: true, flags: { PEOPLE: 0, DENTS: 0, GREY: '0.8', PAINT: 'm.uPaint', TRIM: 'm.uPaint2', WEAR: 'm.uWear', SEED: 'm.uSeed', LAMP: 'lampOf(v.mark)' }, attrs: 'color: vec4f', vary: 'rest: vec3f, side: vec3f, mark: vec4f, bash: f32',
  defs: /* wgsl */`
fn grain(q: vec2f) -> vec2f { return (textureSample(uNoise, uNoiseS, q).rg - 0.5) * 1.8 + 0.5; }
fn spread(p: vec3f, n: vec3f, seed: vec2f) -> vec2f { let a = abs(n); return select(select(p.xy + 3.7, p.zy, a.x > a.z), p.xz, a.y > 0.62) + seed; }
fn lampOf(mark: vec4f) -> f32 { let i = u32(mark.g * 15.94); return m.uLamp[i >> 2u][i & 3u]; }`,
  // Old ones have dents in their panels, burnt ones everywhere.
  vertex: /* wgsl */`
    v.rest = p; v.side = n; v.mark = in.color;
    if (in.color.a < 0.002 || m.uBurnt > 0.0) { p -= n * pow2(max(0.0, sin(p.z * 2.7 + $SEED.x * 9.0) * sin(p.y * 4.1 + $SEED.y * 7.0) * sin(p.x * 3.1 + $SEED.x * 5.0 + 1.2))) * (smoothstep(0.35, 1.0, $WEAR) * 0.05 + m.uBurnt * 0.06); }
#if DENTS
    // Where it was struck: two numbers of four for each blow, the place and how wide it is, how far it was pushed in and how hard the blow was. Panels fold there, lamps go out, the paint is off.
    v.bash = 0.0; if (((u32(m.uRound) >> u32(in.color.a * 255.0 + 0.5)) & 1u) == 0u) { for (var i = 0; i < ${DENTS}; i++) { let d = m.uDents[i * 2]; if (d.w <= 0.0) { continue; } let r = v.rest - d.xyz; let k = exp(-dot(r, r) / (d.w * d.w)); let f = m.uDents[i * 2 + 1];
      let fold = sin(dot(v.rest, vec3f(13.0, 9.0, 11.0)) + f.w * 40.0) * 0.35 + sin(dot(v.rest, vec3f(-7.0, 17.0, 23.0))) * 0.25; p += f.xyz * k * (0.85 + fold); n = normalize(n + (r * 2.0 * dot(f.xyz, n) / (d.w * d.w) + f.xyz * fold * 2.2) * k); v.bash = max(v.bash, saturate(k * f.w * 1.25)); } }
#endif`,
}
const SOLID: Hook = {
  name: 'motor body', flags: { OWN_ORM: 1 },
  before: 'if (m.uBelt != 0.0 && uv.x <= 0.125 && uv.y >= 0.75 && uv.y <= 0.875) { uv.y = 0.75 + 0.0625 * fract((uv.y - 0.75) * 16.0 + m.uBelt); } // the pads of a track run round',
  // The pack: where there is paint and which of the two, roughness, metal.
  surface: /* wgsl */`
    let pack = textureSample(ormMap, ormMapS, uv).rgb; let painted = smoothstep(0.22, 0.42, pack.r); let ao = v.mark.r; let lamp = select(0.0, 1.0, v.mark.g * 15.94 >= 1.0); let own = s.albedo; let wear = $WEAR; var rust = 0.0; var dirt = 0.0; var bare = 0.0;
    var c = own * mix(vec3f(1), mix($TRIM, $PAINT, smoothstep(0.6, 0.9, pack.r)), painted);
    if (wear + m.uBurnt > 0.0) {
      let q = spread(v.rest, v.side, $SEED); let na = grain(q * 0.13); let nb = grain(q * 0.57 + 0.3); let nc = grain(q * 2.3 + 0.7); let nd = grain(mat2x2f(0.8, 0.6, -0.6, 0.8) * q * 5.3); let big = na.x * 0.6 + nb.y * 0.4; let fine = nc.x * 0.6 + nd.y * 0.4; let up = saturate(v.side.y); let low = smoothstep(0.95, 0.12, v.rest.y + (big - 0.5) * 0.9); let iron = step(0.5, pack.b);
      c = mix(c, mix(vec3f(lum(c)), c, 0.55) * 0.86 + 0.025, painted * wear * (0.35 + 0.65 * smoothstep(0.35, 0.7, big)));
      bare = smoothstep(0.0, 0.035, nd.x * 0.2 + nc.y * 0.4 + nb.x * 0.4 + v.mark.b * 0.14 - 0.9 + wear * 0.2) * max(painted, 0.6 * iron);
      rust = max(painted, iron * 0.9) * smoothstep(0.0, 0.09, fine * 0.55 + nb.x * 0.45 + v.mark.b * 0.15 + low * 0.14 - 1.13 + wear * 0.5) * smoothstep(0.12, 0.4, wear);
      dirt = saturate(wear * (low * (0.45 + 0.75 * fine) * 1.15 + up * 0.5 * smoothstep(0.35, 0.75, big) + (1.0 - up) * 0.4 * smoothstep(0.55, 0.8, grain(vec2f(q.x * 2.1, q.y * 0.09)).x) + (1.0 - ao) * 0.35));
      let rusty = mix(vec3f(0.21, 0.075, 0.024), vec3f(0.06, 0.028, 0.016), nc.y) * (0.7 + 0.6 * nd.x); c = mix(mix(c, vec3f(0.31, 0.3, 0.28), bare * 0.8 * smoothstep(0.2, 0.5, wear)), rusty, rust);
      c = mix(c, mix(vec3f(0.115, 0.086, 0.056), vec3f(0.2, 0.165, 0.12), up * 0.6 + nc.x * 0.4), dirt * 0.88);
      if (m.uBurnt > 0.0) { c = mix(c, mix(mix(vec3f(0.014), rusty * 1.5, smoothstep(0.35, 0.75, big + (nc.x - 0.5) * 0.5)), vec3f(0.23, 0.2, 0.18), 0.55 * smoothstep(0.62, 0.85, nb.x * 0.7 + nd.x * 0.3)), m.uBurnt); rust = max(rust, m.uBurnt); }
    }
#if DENTS
    { let q = spread(v.rest, v.side, $SEED); let nc = grain(q * 1.9 + 0.7); let raw = smoothstep(0.42, 0.8, v.bash * (0.55 + nc.x)); c = mix(c, vec3f(0.3, 0.29, 0.28) * (0.5 + nc.y), raw * 0.85 * painted); bare = max(bare, raw); c = mix(c, c * 0.45, smoothstep(0.25, 0.9, v.bash) * 0.6); }
#endif
    let dull = max(rust, dirt); s.albedo = c * mix(1.0, ao, 0.45); s.ao = ao; s.rough = mix(mix(s.rough * pack.g, 0.55, bare * 0.5), 0.93, dull); s.metal *= pack.b * (1.0 - dull); s.glow += (own + own * own) * lamp * $LAMP * (1.0 - m.uBurnt) * smoothstep(0.55, 0.3, v.bash);
    s.coat *= max(painted, lamp) * (1.0 - max(rust, dirt * 0.95)) * (1.0 - 0.55 * wear) * smoothstep(0.1, 0.8, ao); s.coatRough = max(s.coatRough, 0.32 * wear);`,
  lit: EDGE,
}
/** What glass mirrors is as bright as on anything else, however much one sees through it: its own colour is multiplied with its alpha, light that glances off is not. */
const GLASS: Hook = {
  name: 'motor glass', flags: { NO_AIR: 1 },
  surface: /* wgsl */`
    let q = spread(v.rest, v.side, $SEED); let film = $WEAR * smoothstep(0.25, 0.85, grain(q * 0.31).x * 0.6 + grain(q * 1.7).y * 0.4 + $WEAR * 0.25);
    s.alpha = select(mix(s.alpha, 0.86, film * 0.85), mix(0.12, 0.6, film), v.mark.g > 0.06); s.albedo = mix(s.albedo, vec3f(0.2, 0.17, 0.125), film); s.rough = mix(s.rough, 0.7, film); s.glow += vec3f(1.0, 0.9, 0.72) * $LAMP * 1.4;
#if DENTS
    { let w = abs(grain(q * 1.1 + 0.2).x - 0.5); let crack = smoothstep(0.03, 0.0, w) * smoothstep(0.12, 0.5, v.bash); s.alpha = mix(s.alpha, 0.85, crack); s.albedo = mix(s.albedo, vec3f(0.8, 0.86, 0.86), crack); s.rough = mix(s.rough, 0.6, crack); }
#endif`,
  ready: 's.albedo *= s.alpha;', end: 'let far = airAt(v.at, g.eye); color = mix(color, far.rgb * s.alpha, far.a);',
}
/** The same for many of one kind (kit/traffic/fleet.ts): each copy has paint, wear and lamps of its own, its wheels turn and steer, and its body leans on its springs. Which corner belongs to what says its bone. */
const FLEET: Hook = {
  name: 'fleet', alike: true, flags: { PAINT: 'v.paint.rgb', TRIM: 'v.trim.rgb', WEAR: 'v.paint.a', SEED: 'seedOf(v.paint)', LAMP: 'v.lit' }, attrs: 'iPaint: vec4f,\niTrim: vec4f,\niRide: vec4f', vary: 'paint: vec4f, trim: vec4f, lit: f32',
  defs: 'fn seedOf(p: vec4f) -> vec2f { return fract(p.rg * 37.3 + p.ba * 11.9) * 5.0; }',
  // iTrim.w says which lamps burn, a bit for each; iRide how far the wheels have turned, how they are steered, and how the body nods and rolls.
  vertex: /* wgsl */`
    v.paint = in.iPaint; v.trim = in.iTrim;
    { let bits = u32(in.iTrim.w + 0.5); let i = u32(in.color.g * 15.94); v.lit = m.uLamp[i >> 2u][i & 3u] * f32((bits >> i) & 1u) + select(0.0, m.uLamp[0].w * f32((bits >> 3u) & 1u), i == 2u);
      let hub = m.uHubs[min(u32(in.color.a * 255.0 + 0.5), 15u)]; let ride = in.iRide;
      if (hub.w > 0.5) { let c = cos(ride.x); let k = sin(ride.x); var q = p - hub.xyz; q = vec3f(q.x, q.y * c - q.z * k, q.y * k + q.z * c); n = vec3f(n.x, n.y * c - n.z * k, n.y * k + n.z * c);
        if (hub.w < 1.5) { let e = cos(ride.y); let f = sin(ride.y); q = vec3f(q.x * e + q.z * f, q.y, q.z * e - q.x * f); n = vec3f(n.x * e + n.z * f, n.y, n.z * e - n.x * f); } p = q + hub.xyz; }
      else { let up = p.y - 0.4; p = vec3f(p.x - up * ride.w, p.y + p.x * ride.w - p.z * ride.z, p.z + up * ride.z); } }`,
}
export interface MotorLook { color?: Tint; accent?: Tint; wear?: number; wreck?: boolean; lights?: boolean | MotorLights; seed?: number; /** Blows leave dents on it (dents.ts). */ dents?: boolean }
const PAINTS = ['#7d1f1c', '#23405f', '#c9c6ba', '#4a5347', '#8c8f91', '#2a2d30', '#b59b62', '#5f2a1c', '#e2e2dd', '#35586a', '#6b6a3c', '#a8431f'], OWN: Record<string, [string, string?]> = { real_police_car: ['#f0f1f0', '#101418'], real_ambulance: ['#eeeeea', '#d2450f'], real_jeep: ['#474a31'], real_bus: ['#d9cfb4', '#8c2a20'], real_tractor: ['#a62a1c', '#d8d2c0'], real_forklift: ['#d8901a', '#26282a'], real_snowcat: ['#c2321c', '#e6e2d4'], real_helicopter: ['#e4e4de', '#a02a1c'], real_boat: ['#e9e8e2', '#1f4a63'], real_motorbike: ['#1d2f4c', '#c9c9c4'] }
/** Paint, wear and lamps of one vehicle, or of a batch of equal ones. */
export class Skin {
  readonly solid: MeshPhysicalMaterial; readonly glass: MeshPhysicalMaterial; lights: MotorLights = {}
  readonly u = { uNoise: { value: null as any }, uWear: { value: 0 }, uBelt: { value: 0 }, uBurnt: { value: 0 }, uPaint: { value: new Color() }, uPaint2: { value: new Color() }, uSeed: { value: new Vector2() }, uLamp: { value: new Float32Array(COUNT) }, uHubs: { value: new Float32Array(64) }, uDents: { value: new Float32Array(DENTS * 8) }, uRound: { value: 0 } }
  /** fleet: for many copies. */ constructor(readonly g: Game, name: string, o: MotorLook, fleet = false) {
    const low = g.render.quality.name === 'low', t = (k: string) => g.assets.texture(`motors/machines${k}`), pack = t('_pack'), s = this.solid = new MeshPhysicalMaterial({ map: t(''), normalMap: t('_n'), roughnessMap: pack, metalnessMap: pack, roughness: 1, metalness: 1, clearcoat: low ? 0 : 1, clearcoatRoughness: 0.035 }); s.name = 'motor'
    const gl = this.glass = new MeshPhysicalMaterial({ color: '#2c3633', roughness: 0.025, metalness: 0, transparent: true, opacity: 0.32, premultipliedAlpha: true, depthWrite: false, side: DoubleSide, envMapIntensity: 1.5 }); gl.name = 'motor glass'
    const own = OWN[name] ?? [], seed = o.seed ?? 0; toColor(o.color ?? own[0] ?? PAINTS[seed % PAINTS.length], this.u.uPaint.value); toColor(o.accent ?? own[1] ?? '#d9d6cb', this.u.uPaint2.value); this.u.uNoise.value = worldNoise(g); this.u.uSeed.value.set(seed * 0.37 % 5, seed * 0.61 % 5)
    const { uHubs, uDents, uRound, ...plain } = this.u, sheet: Hook = { ...SHEET, uniforms: o.dents ? { ...plain, uDents, uRound } : plain, flags: { ...SHEET.flags, DENTS: o.dents ? 1 : 0 } }, many: Hook = { ...FLEET, uniforms: { uHubs } }, on = (m: Material, h: Hook) => hook(fleet ? hook(hook(m, sheet), many) : hook(m, sheet), h); on(s, SOLID); on(gl, GLASS); this.wear(o.wreck ? Math.max(0.8, o.wear ?? 1) : o.wear ?? 0); this.u.uBurnt.value = o.wreck ? 1 : 0; this.lights = lightsOf(o.lights)
  }
  wear(k: number) { if (!(k >= 0 && k <= 1)) fail(`wear is ${k}.`, '0 is new, 0.5 an old one in daily use, 1 a rusty hulk: { wear: 0.5 }.'); this.u.uWear.value = k }
  /** Indicators blink, turning lights turn. */
  frame(t: number) {
    const L = this.lights, l = this.u.uLamp.value, night = 1 - GLOBALS.gWhite.value, k = 0.75 + 1.5 * (1 - night), on = (b: any, x: number) => b ? x * k : 0, tick = t * 1.45 % 1 < 0.52, turn = (off: number) => { const a = (t * 1.9 + off) % 1; return L.alarm ? (a < 0.09 || a > 0.17 && a < 0.27 ? 1 : a < 0.4 ? 0.12 : 0.02) * 10 * k : 0 }
    l[LAMPS.head] = on(L.head, 4.2); l[LAMPS.tail] = on(L.tail, 1.9) + on(L.brake, 7); l[LAMPS.brake] = on(L.brake, 9); l[LAMPS.left] = on((L.left || L.hazard) && tick, 5); l[LAMPS.right] = on((L.right || L.hazard) && tick, 5); l[LAMPS.back] = on(L.back, 4); l[LAMPS.dash] = on(L.tail, 0.32); l[LAMPS.work] = on(L.work, 8); l[LAMPS.sign] = on(L.tail, 1.1); l[LAMPS.blue] = turn(0); l[LAMPS.red] = turn(0.5)
  }
  dispose() { this.solid.dispose(); this.glass.dispose() }
}
export const lightsOf = (o?: boolean | MotorLights): MotorLights => o === true ? { head: true, tail: true } : !o ? {} : { ...o }

// ---- the beams one sees in the air
let beamParts: [BufferGeometry, Shader] | undefined
const BEAM = /* wgsl */`
#include object, behind
struct In { position: vec3f, normal: vec3f, along: f32, slot: u32 }
struct Vary { along: f32, far: f32, eye: vec3f, side: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let w = place(o, in.position); return Vary(g.viewProj * vec4f(w, 1), in.along, dot(w - g.eye, g.look), g.eye - w, aim(o, in.normal)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let k = pow(abs(dot(normalize(v.side), normalize(v.eye))), 2.4) * smoothstep(0.6, 3.0, length(v.eye)) * pow(1.0 - v.along, 2.0) * smoothstep(0.0, 0.04, v.along) * smoothstep(0.0, 0.8, behindDepth(screenUv(v.clip)) - v.far);
  return vec4f(vec3f(1.0, 0.86, 0.62) * k * (0.35 + clamp(g.fog.x * 60.0, 0.0, 1.6)) * 0.16 * pow(1.0 - g.white, 1.2), 1);
}`
function beam(places: [number, number, number][]) {
  if (!beamParts) { const n = 20, rows = 7, L = 11, p: number[] = [], no: number[] = [], a: number[] = [], ix: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= n; j++) { const s = (i / rows) ** 1.6, r = 0.07 + s * 2.5, w = j / n * Math.PI * 2; p.push(Math.cos(w) * r, Math.sin(w) * r * 0.55 - s * 0.7, s * L); no.push(Math.cos(w), Math.sin(w), -0.2); a.push(s); if (i < rows && j < n) { const q = i * (n + 1) + j; ix.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1) } } const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(Float32Array.from(p), 3)); g.setAttribute('normal', new BufferAttribute(Float32Array.from(no), 3)); g.setAttribute('along', new BufferAttribute(Float32Array.from(a), 1)); g.setIndex(ix); beamParts = [g, new Shader({ ...LIGHT, name: 'motor beam', side: DoubleSide, code: BEAM })] }
  const o = new Group(); for (const q of places) { const m = new Mesh(...beamParts); m.position.set(q[0], q[1], q[2] + 0.02); m.userData.noCollide = true; m.renderOrder = 5; o.add(m) } return o
}

/** One vehicle that can move its parts. */
export class MotorModel {
  readonly root = new Group(); readonly bones: Record<string, Object3D> = {}; readonly shape: Shape; readonly skin: Skin; readonly solid: SkinnedMesh; readonly glass: SkinnedMesh; readonly meta: MotorMeta
  private level = 0; private beams?: Object3D
  constructor(readonly g: Game, readonly name: string, o: MotorLook) {
    const s = this.shape = shapeOf(g.assets.model(name)); this.meta = s.meta; this.skin = new Skin(g, name, o); this.root.name = name
    const list = s.bones.map((b) => { const x = new Bone(); x.name = b.name; this.bones[b.name] = x; return x }); s.bones.forEach((b, i) => { const p = b.parent ? s.bones.find((x) => x.name === b.parent)! : undefined; list[i].position.copy(b.at); if (p) list[i].position.sub(p.at); (p ? this.bones[p.name] : this.root).add(list[i]) })
    if (s.meta.steer && this.bones.steering) { const c = new Object3D(), w = this.bones.steering, p = w.parent!; c.name = 'column'; c.position.copy(w.position); c.rotation.x = s.meta.steer.tilt * Math.PI / 180; p.add(c); c.add(w); w.position.set(0, 0, 0); w.rotation.x = -c.rotation.x }
    this.root.updateMatrixWorld(true); const skel = new Skeleton(list), mesh = (geo: BufferGeometry, m: Material) => { const x = new SkinnedMesh(geo, m); x.bind(skel, x.matrixWorld); x.receiveShadow = true; x.boundingSphere = new Sphere(geo.boundingSphere!.center.clone(), geo.boundingSphere!.radius * 1.2); this.root.add(x); return x }
    if (s.meta.steer && this.bones.steering) { this.bones.steering.rotation.x = 0; this.bones.steering.updateMatrixWorld(true); const i = list.indexOf(this.bones.steering as Bone); skel.boneInverses[i].copy(this.bones.steering.matrixWorld).invert() }
    this.solid = mesh(s.solid[0], this.skin.solid); this.solid.castShadow = true; this.solid.name = 'motor'; this.glass = mesh(s.glass[0], this.skin.glass); this.glass.name = 'motor glass'; this.glass.renderOrder = 2; if (o.wreck) this.glass.visible = false; g.render.gpu?.shapes.expect(...s.solid, ...s.glass)
    this.show()
  }
  /** The body leans on its springs; its wheels stay on the road. */ get body() { return this.bones.body }
  get names() { return Object.keys(this.meta.hinges ?? {}).concat(Object.keys(this.bones).filter((n) => /^door/.test(n) && !this.meta.hinges?.[n])) }
  hinge(name: string): { ob: Object3D; axis: 'x' | 'y' | 'z'; by: number; slide?: boolean } {
    if (!this.names.includes(name)) fail(`${this.name} has no part called "${name}" that opens.`, this.names.length ? `${suggest(name, this.names)}` : 'Nothing on it opens.')
    const h = this.meta.hinges?.[name] ?? ['y', /l$/.test(name) ? 1.15 : -1.15]; return { ob: this.bones[name], axis: h[0], by: h[1], slide: /slide/.test(name) }
  }
  lights(o: MotorLights) { this.skin.lights = o; this.show() }
  private show() {
    const on = this.skin.lights.head, at = this.meta.lamps.head ?? []; if (on && !this.beams && at.length && this.g.render.quality.name !== 'low') { this.beams = beam(at); (this.bones.head ?? this.body).add(this.beams) } if (this.beams) this.beams.visible = !!on
  }
  frame(t: number) {
    this.skin.frame(t); let d = Infinity; for (const r of this.g.render.rigs) d = Math.min(d, r.three.position.distanceTo(this.solid.getWorldPosition(_v)) * r.three.fov / 60)
    const size = Math.max(4, this.shape.size.z) / 4.5 * this.g.render.quality.view, k = d < 13 * size ? 0 : d < 42 * size ? 1 : 2; if (k !== this.level) { this.level = k; this.solid.geometry = this.shape.solid[k]; this.glass.geometry = this.shape.glass[k] }
  }
  dispose() { this.skin.dispose(); this.solid.skeleton.dispose() }
  /** What g.vehicle needs to drive it. */
  rig(): VehicleRig {
    const s = this.shape, m = this.meta, seat = new Object3D(); seat.name = 'seat'; if (m.seat) seat.position.fromArray(m.seat); this.body.add(seat)
    const wheels = s.bones.filter((b) => /^wheel/.test(b.name)), mid = (Math.max(...wheels.map((w) => w.at.z)) + Math.min(...wheels.map((w) => w.at.z))) / 2
    return { chassis: this.body, wheels: wheels.map((b) => ({ node: this.bones[b.name], r: b.at.y, x: b.at.x, y: b.at.y, z: b.at.z, steer: /tractor|forklift/.test(this.name) ? /forklift/.test(this.name) ? b.at.z < mid : b.at.z > mid : b.at.z > mid + 0.2, spin: 0, drop: 0, lean: Math.abs(b.at.x) < 0.05 })), size: s.size.clone(), ride: m.kind === 'boat' ? -0.3 : 0, seat, pose: m.pose ?? 'drive', exhausts: m.exhaust ? [new Vector3(...m.exhaust)] : [], flames: [], rotors: (m.spin ?? []).map((r) => ({ node: this.bones[r.part], axis: new Vector3(r.axis === 'x' ? 1 : 0, r.axis === 'y' ? 1 : 0, r.axis === 'z' ? 1 : 0), speed: r.speed })), steering: this.bones.steering, bars: this.bones.bars, squash: false, barrelZ: 0, motor: this }
  }
}
const _v = new Vector3()

// ---- lamps that light the road
/** The lights a vehicle throws on the world around it. */
export class Beams {
  private made: Partial<Record<string, Lamp[]>> = {}
  constructor(readonly g: Game, readonly e: Entity, readonly meta: MotorMeta) {}
  set(L: MotorLights) {
    const at = this.meta.lamps, s = this.e.scale.x, mid = (l: [number, number, number][]) => l.reduce((a, p) => [a[0] + p[0] / l.length, a[1] + p[1] / l.length, a[2] + p[2] / l.length], [0, 0, 0]).map((x) => x * s) as [number, number, number], need = (k: string, on: any, make: () => Lamp[]) => { if (on && !this.made[k]) this.made[k] = make(); for (const l of this.made[k] ?? []) { l.enabled = !!on; l._looks = true } }
    if (at.head?.length) need('head', L.head, () => { const p = mid(at.head!); return [this.g.light({ on: this.e, pos: [p[0], p[1], p[2] + 0.12], toward: [p[0] * 0, -0.09, 1] as any, cone: 0.95, power: 7, range: 42, color: '#ffe6bd', shadow: true }), ...at.head!.map((q) => this.g.light({ on: this.e, pos: q.map((x, i) => x * s + (i === 2 ? 0.1 : 0)) as any, power: 0.22, range: 2.2, color: '#ffe6bd', glow: true }))] })
    if (at.tail?.length) need('tail', L.tail, () => [this.g.light({ on: this.e, pos: mid(at.tail!).map((x, i) => x - (i === 2 ? 0.3 : 0)) as any, power: 0.16, range: 4, color: '#ff2a12' })])
    if (at.work?.length) need('work', L.work, () => { const p = mid(at.work!), way = p[2] < -1 ? -1 : 1; return [this.g.light({ on: this.e, pos: [p[0], p[1], p[2] + 0.15 * way], toward: [0, -0.3, way] as any, cone: 1.2, power: 7, range: 34, color: '#fff2d8' })] })
    for (const k of ['blue', 'red'] as const) if (at[k]?.length) need(k, L.alarm, () => { const p = mid(at[k]!); return [this.g.light({ on: this.e, pos: [p[0], p[1] + 0.25, p[2]], power: 1, range: 9, color: this.meta.alarm ?? (k === 'blue' ? '#2a62ff' : '#ff2418'), glow: true })] })
    this.on = L
  }
  private on: MotorLights = {}
  frame(u: Float32Array) { if (!this.on.alarm) return; for (const k of ['blue', 'red'] as const) for (const l of this.made[k] ?? []) l.power = Math.max(0.001, u[LAMPS[k]] * 0.1) }
}

/** A realistic vehicle standing about: g.prop('real_sedan', { color, wear, lights }). */
export class Motor extends Prop {
  /** @internal */ _model?: MotorModel; private skin: Skin; private look: MotorLook; private lit?: Beams; private meta: MotorMeta; private angles: Record<string, number> = {}; private turning = 0
  constructor(g: Game, readonly model: string, o: PropOptions, look: MotorLook) {
    const key = () => `${model}|motor|${JSON.stringify(look)}`, shape = shapeOf(g.assets.model(model)), lists = kinds(g); let k = lists.skins.get(key()); if (!k) lists.skins.set(key(), k = new Skin(g, model, look))
    super(g, standing(o), key(), () => partsFor(shape, k!, o.shadow !== false, !!look.wreck), () => { const m = this._model = new MotorModel(g, model, look); m.lights(this.skin.lights); this.skin = m.skin; lists.models.add(m); this.dress(); return m.root })
    this.skin = k; this.look = look; this.meta = shape.meta; this.on('remove', () => this.drop()); if (look.lights) (this.lit = new Beams(g, this, this.meta)).set(this.skin.lights)
  }
  private drop() { if (this._model) { kinds(this.g).models.delete(this._model); this._model.dispose(); this._model = undefined } }
  private free() { void this.object; return this._model! }
  /** A burnt one lies on its rims and has lost a door. */
  private dress() {
    if (!this.look.wreck) return; const m = this._model!, seed = this.look.seed ?? 0, doors = Object.keys(m.bones).filter((n) => /^door_/.test(n)); for (const [n, b] of Object.entries(m.bones)) if (/^wheel/.test(n)) b.position.y -= 0.035
    if (doors.length) m.bones[doors[seed % doors.length]].scale.setScalar(1e-4); m.body.position.y -= 0.055; m.body.rotation.set(seed % 3 * 0.006 - 0.006, 0, seed % 2 ? 0.014 : -0.014)
  }
  /** Its lamps: true for head and tail lights, or some: { head, tail, brake, left, right, hazard, back, alarm, work }. */
  lights(on: boolean | MotorLights = true) {
    const L = lightsOf(on); if (!this._model) { this.look = { ...this.look, lights: on }; this.free() } this._model!.lights(L); (this.lit ??= new Beams(this.g, this, this.meta)).set(L); return this
  }
  /** Names of what opens: door_l, door_r, bonnet, boot … */ get doors() { return Object.keys(this.meta.hinges ?? {}).concat((this.g.assets.meta('model', this.model)!.parts ?? []).filter((n) => /^door/.test(n) && !this.meta.hinges?.[n])) }
  /** Opens a door, the bonnet or the boot: car.open('boot'). Without a name the driver's door. close() shuts it. Can be awaited. */
  override open(name: string | number | unknown = 'door_l', seconds = 0.7): Promise<unknown> { return this.move(typeof name === 'string' ? name : 'door_l', true, typeof name === 'number' ? name : seconds) }
  override close(name: string | number = 'door_l', seconds = 0.5): Promise<unknown> { return this.move(typeof name === 'string' ? name : 'door_l', false, typeof name === 'number' ? name : seconds) }
  /** Is this one open? */ opened(name = 'door_l') { return !!this.angles[name] }
  private move(name: string, on: boolean, seconds: number): Promise<unknown> {
    const h = this.free().hinge(name); if (!!this.angles[name] === on) return Promise.resolve(); this.angles[name] = on ? 1 : 0; this.isOpen = Object.values(this.angles).some(Boolean); this.g.sfx?.(on ? 'car_door_1' : 'car_door_2', { at: this, volume: 0.6 }); this.emit(on ? 'open' : 'close', name)
    const to: any = h.slide ? h.ob.position : h.ob.rotation; const rest = this._rest[name] ??= to[h.axis]; return this.g.tween(to, { [h.axis]: rest + (on ? h.by : 0) }, seconds, { ease: on ? 'out' : 'in' } as any) as any
  }
  private _rest: Record<string, number> = {}
  /** Turns the rotor of a helicopter, or the engine of anything else shakes it: 1 is full speed, 0 stops. */
  override spin(speed = 1) { const m = this.free(); if (!m.meta.spin) fail(`${this.label} has no rotor.`, "real_helicopter has one. Wheels: car.part('wheel_fl').rotation.x."); this.turning = speed; return this }
  /** Rust, dirt, dents: 0 is new, 1 a hulk. */ override wear(amount: number) { if (!this._model) { this.look = { ...this.look, wear: amount } } this.free().skin.wear(amount); return this }
  /** @internal */ _shown(t: number, dt: number) { const m = this._model; if (m) { m.frame(t); if (this.turning) for (const s of m.meta.spin ?? []) m.bones[s.part].rotation[s.axis] += s.speed * this.turning * dt } this.lit?.frame(this.skin.u.uLamp.value) }
}
const partsFor = (s: Shape, k: Skin, shadow: boolean, bare: boolean): Part[] => { const off = [0, 0.012, 0.04], local = new Object3D().matrix; return [{ lods: s.solid, off, material: k.solid, local, shadow }, ...(bare || !s.glass[0].index!.count ? [] : [{ lods: s.glass, off, material: k.glass, local, shadow: false }])] }
interface Kinds { skins: Map<string, Skin>; models: Set<MotorModel>; props: Set<Motor> }
const all = new WeakMap<Game, Kinds>()
export const kinds = (g: Game) => { let k = all.get(g); if (!k) all.set(g, k = { skins: new Map(), models: new Set(), props: new Set() }); return k }
export const motorsFrame = (g: Game, dt: number) => { const k = kinds(g), t = GLOBALS.gTime.value; for (const s of k.skins.values()) s.frame(t); for (const p of k.props) if (p.alive) p._shown(t, dt); else k.props.delete(p) }
export const motorsEnd = (g: Game) => { const k = kinds(g); for (const s of k.skins.values()) s.dispose(); for (const m of k.models) m.dispose(); k.skins.clear(); k.models.clear(); k.props.clear() }
/** What motors show only later, to be made ready with the scene: a parked one that opens or is lit gets bones of its own, and head lamps get their beams. */
export function motorsLater(g: Game): Object3D[] {
  const k = kinds(g), p = [...k.props].find((x) => !x._model), out: Object3D[] = []; if (p) { const m = new MotorModel(g, p.model, {}); k.models.add(m); out.push(m.root) }
  if ((k.props.size || k.models.size) && g.render.quality.name !== 'low') out.push(beam([[0, 0, 0]])); return out
}
/** Boxes one bumps into: cheap, and nobody gets stuck in a wheel arch. */
export const hullOf = (md: ModelData) => { const o = new Object3D(); for (const [x, y, z, w, h, d] of (md.meta.motor as MotorMeta).boxes) { const m = new Mesh(new BoxGeometry(w, h, d)); m.position.set(x, y, z); o.add(m) } return o }
/** Makes the vehicle that g.prop was asked for. */
export function parkMotor(g: Game, name: string, o: PropOptions): Motor {
  const { color, accent, wear, lights, wreck, ...rest } = o, list = kinds(g), look: MotorLook = { color, accent, wear, lights, wreck, seed: color === undefined || wear ? Math.abs(Math.round((Array.isArray(o.pos) ? (o.pos[0] as number) * 7 + (o.pos.at(-1) as number) * 13 : list.props.size))) % 12 : 0 }
  const e = new Motor(g, name, { name, ...rest } as PropOptions, look), md = g.assets.model(name); if (o.body !== 'none') g.physics.add(e, { shape: o.body === 'dynamic' ? 'hull' : 'mesh', ...rest } as any, hullOf(md)); e._batch(); list.props.add(e); if (wreck) void e.object; return e
}
