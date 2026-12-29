// Ground that somebody has laid: a paved square, a deck of boards, a car park, a dance floor, a court for ball games. One word each: g.pave('square', { at: [0, 20], r: 12 }). In a landscape the ground under it is made level and nothing grows
// through it. What it looks like is worked out for every pixel in metres, stone by stone and board by board, so it is as sharp from near as from afar and needs no pictures.
import { BoxGeometry, Color, CylinderGeometry, Mesh, MeshPhysicalMaterial, Vector3, Vector4, type Material } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { toColor, toVec, type Place, type Tint } from '../core/math'
import { hook } from '../gpu/shader'

export type PaveKind = 'square' | 'deck' | 'carpark' | 'dancefloor' | 'court' | 'earth'
export interface PaveOptions {
  /** Its middle. Default [0, 0]. */
  at?: Place
  /** Metres from the middle to the edge of a round one. Default 8. */
  r?: number
  /** Width and depth of a rectangle instead, in metres. Default for 'deck', 'carpark' and 'court': a rectangle that suits them. */
  size?: [number, number]
  /** Turns it, in radians. */
  rot?: number
  /** Another colour: of the stones, the boards, the lit tiles. */
  color?: Tint
  /** Metres that it stands above the ground. Default 0.06, a deck 0.2. */
  high?: number
  /** Height of the ground it makes level in a landscape. Default: the average of what was there. */
  height?: number
}
interface Kind { /** Its colour. */ color: string; high: number; /** What steps on it sound like. */ sound: string; rough: number; /** What it is unless one says: a rectangle so large. */ size?: [number, number]; look: number }
const KINDS: Record<Exclude<PaveKind, 'earth'>, Kind> = {
  square: { color: '#a0937f', high: 0.06, sound: 'stone', rough: 0.86, look: 0 }, deck: { color: '#a4764a', high: 0.2, sound: 'wood', rough: 0.78, size: [10, 7], look: 1 },
  carpark: { color: '#4b4c4f', high: 0.05, sound: 'stone', rough: 0.93, size: [30, 18], look: 2 }, dancefloor: { color: '#ff3fa4', high: 0.12, sound: 'metal', rough: 0.22, size: [9.6, 9.6], look: 3 }, court: { color: '#2f7f94', high: 0.04, sound: 'stone', rough: 0.85, size: [28, 15], look: 4 },
}
/** Something laid on the land, for maps. */ export interface Laid { x: number; z: number; r: number; half?: [number, number]; rot: number; color: string; /** What steps on it sound like. */ sound: string }
/** Metres from the edge of something laid to a place, below 0 within it. */
export function beyond(l: { x: number; z: number; r: number; half?: readonly [number, number]; rot: number }, x: number, z: number): number {
  const dx = x - l.x, dz = z - l.z, { half } = l; if (!half) return Math.sqrt(dx * dx + dz * dz) - l.r; const c = Math.cos(l.rot), s = Math.sin(l.rot), a = Math.abs(dx * c - dz * s) - half[0], b = Math.abs(dx * s + dz * c) - half[1]; return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b)
}
/** What others call them. */ const ALSO: Record<string, PaveKind> = { plaza: 'square', paved: 'square', pavement: 'square', paving: 'square', market: 'square', marketplace: 'square', piazza: 'square', courtyard: 'square', terrace: 'square', patio: 'square', stone: 'square', cobbles: 'square', boards: 'deck', planks: 'deck', wood: 'deck', porch: 'deck', parking: 'carpark', car_park: 'carpark', parkinglot: 'carpark', parking_lot: 'carpark', asphalt: 'carpark', tarmac: 'carpark', dance: 'dancefloor', dance_floor: 'dancefloor', disco: 'dancefloor', pitch: 'court', field: 'court', sports: 'court', dirt: 'earth', bare: 'earth', soil: 'earth', path: 'earth' }
const beat = { value: 0 }, _c = new Color()

/** uPave: which one, half its width and depth, or its radius and 0. uTurn: cosine and sine of its turn. */
const LAID = (look: number) => ({
  name: `paved ${look}`, flags: { PAVE: look }, vary: 'lie: vec3f', vertex: 'v.lie = in.position;', defs: `#include noise
struct Laid { hue: vec3f, rough: f32, bump: vec2f, glow: vec3f, shiny: f32 }
/// How far inside the edge of a stone a place is, in metres. p from its middle, h half its size, r how round its corners are.
fn stoneIn(p: vec2f, h: vec2f, r: f32) -> f32 { let q = abs(p) - h + r; return r - length(max(q, vec2f(0))) - min(max(q.x, q.y), 0.0); }
/// One stone: its own shade, a rounded back, and the joint around it. px: metres of a pixel.
fn stone(p: vec2f, h: vec2f, id: vec3f, hue: vec3f, q: vec2f, px: f32) -> Laid {
  let d = stoneIn(p, h, 0.02 + 0.03 * id.x); let fine = smoothstep(0.02, 0.004, px); let edge = smoothstep(0.0, 0.012 + px * 0.7, d); let worn = noise2(q * 3.1) * 0.5 + noise2(q * 11.0 + 7.0) * 0.3 * fine + noise2(q * 47.0) * 0.2 * fine;
  var o: Laid; o.hue = hue * (0.72 + 0.42 * id.y) * mix(vec3f(1.04, 1.0, 0.93), vec3f(0.95, 1.0, 1.06), id.z) * (0.78 + 0.44 * worn); let moss = smoothstep(0.6, 0.85, noise2(q * 0.55 + 3.0)); let joint = mix(vec3f(0.085, 0.073, 0.058), vec3f(0.08, 0.095, 0.04), moss) * (0.7 + 0.6 * worn);
  o.hue = mix(mix(joint, o.hue, 0.45), mix(joint, o.hue, edge), smoothstep(0.09, 0.02, px)); o.rough = mix(0.97, 0.84 - 0.16 * id.x * edge, edge); let k = p / h; o.bump = k * k * k * k * k * (0.5 * edge * smoothstep(0.05, 0.012, px)) + (vec2f(noise2(q * 23.0), noise2(q * 23.0 + 40.0)) - 0.5) * 0.16 * fine; return o;
}
/// How much a painted line of that width covers a pixel, d metres from its middle.
fn drawn(d: f32, wide: f32, px: f32) -> f32 { return 1.0 - smoothstep(wide * 0.5 - px * 0.6, wide * 0.5 + px * 0.6, abs(d)); }
fn laid(q: vec2f, px: f32) -> Laid {
  var o: Laid; let size = m.uPave.xy; let round = size.y <= 0.0; let r = length(q); let rim = select(min(size.x - abs(q.x), size.y - abs(q.y)), size.x - r, round); let hue = m.uHue; let turn = atan2(q.y, q.x) / 6.2831853;
#if PAVE == 0
  let light = hue * vec3f(1.75, 1.66, 1.48); let border = 0.62;
  if (round) { // rings of setts round a middle stone, lighter bands in between, broad slabs at the rim
    let slab = rim < border; let wide = select(0.27, border, slab); let ring = select(floor(r / wide), 1e3, slab); let mid = select((ring + 0.5) * wide, size.x - border * 0.5, slab); let n = max(round_(6.2831853 * mid / select(0.31, 0.95, slab)), 5.0); let shift = hash11(ring + 3.0); let a = fract(turn + 0.5 + shift) * n; let i = floor(a); let id = hash23(vec2f(i, ring) + 0.5);
    if (ring < 1.0 && !slab) { return stone(q, vec2f(0.25), vec3f(0.9, 0.5, 0.5), light, q, px); }
    let band = slab || (u32(ring) % 9u) == 8u; let p = vec2f((a - i - 0.5) * 6.2831853 * mid / n, r - mid); o = stone(p, vec2f(3.1415927 * mid / n, wide * 0.5) - 0.009, id, select(hue, light, band), q, px); let c = q / max(r, 1e-3); o.bump = vec2f(-c.y, c.x) * o.bump.x + c * o.bump.y; return o;
  }
  if (rim < border) { let along = size.x - abs(q.x) > size.y - abs(q.y); let t = select(q.y, q.x, along); let n = floor(t / 0.98); let p = vec2f(t - (n + 0.5) * 0.98, rim - border * 0.5); o = stone(p, vec2f(0.49, border * 0.5) - 0.009, hash23(vec2f(n, select(2.0, 5.0, along) + sign(select(q.x, q.y, along)))), light, q, px); o.bump = select(vec2f(o.bump.y * -sign(q.x), o.bump.x), vec2f(o.bump.x, o.bump.y * -sign(q.y)), along); return o; }
  { let g1 = vec2f(4.86, 4.86); let c = abs(fract(q / g1 + 0.5) - 0.5) * g1; let row = floor(q.y / 0.27); let n = floor(q.x / 0.36 + hash11(row) * 7.0); let p = vec2f((q.x / 0.36 + hash11(row) * 7.0 - n - 0.5) * 0.36, q.y - (row + 0.5) * 0.27); let cross = c.y < 0.135 || c.x < 0.18; return stone(p, vec2f(0.18, 0.135) - 0.008, hash23(vec2f(n, row)), select(hue, light, cross), q, px); }
#elif PAVE == 1
  let frame = rim < 0.14 && !round; var u = q; if (frame && size.x - abs(q.x) < size.y - abs(q.y)) { u = q.yx; } let wide = 0.143; let row = floor(u.y / wide); let shift = hash11(row * 1.7 + 0.3) * 2.9; let n = floor((u.x + shift) / 2.9); let id = hash23(vec2f(row, n)); let at = vec2f((fract((u.x + shift) / 2.9) - 0.5) * 2.9, u.y - (row + 0.5) * wide);
  let d = stoneIn(at, vec2f(1.45, wide * 0.5) - 0.003, 0.006); let edge = smoothstep(0.0, 0.004 + px * 0.6, d); let fine = smoothstep(0.012, 0.002, px); let grain = noise2(vec2f(u.x * 1.6 + id.x * 50.0, u.y * 60.0)) * 0.6 + noise2(vec2f(u.x * 7.0, u.y * 190.0)) * 0.4 * fine; let grey = smoothstep(0.35, 0.75, noise2(q * 0.4 + id.xy * 3.0));
  o.hue = mix(hue, vec3f(lum(hue)) * vec3f(1.2, 1.16, 1.08), 0.42 * grey) * (0.72 + 0.4 * id.y) * (0.72 + 0.5 * grain); let nail = smoothstep(0.007, 0.004, length(vec2f(abs(at.x) - 1.38, abs(at.y) - 0.042))) * fine; o.hue = mix(o.hue, vec3f(0.09), nail); o.hue = mix(mix(o.hue, vec3f(0.02), 0.12), o.hue * mix(0.12, 1.0, edge), smoothstep(0.05, 0.01, px)); o.rough = 0.72 + 0.2 * grain; o.bump = vec2f(0.0, pow5(at.y / (wide * 0.5)) * 0.35 * smoothstep(0.03, 0.006, px) + (grain - 0.5) * 0.12 * fine); if (frame && size.x - abs(q.x) < size.y - abs(q.y)) { o.bump = o.bump.yx; } return o;
#elif PAVE == 2
  let fine = smoothstep(0.02, 0.003, px); let n = noise2(q * 0.35) * 0.5 + noise2(q * 1.9 + 3.0) * 0.3 + noise2(q * 9.0) * 0.2; let grit = hash21(floor(q * 95.0)); o.hue = hue * (0.72 + 0.5 * n) * (1.0 + (grit - 0.5) * 0.55 * fine); o.rough = 0.95; o.bump = (vec2f(noise2(q * 60.0), noise2(q * 60.0 + 9.0)) - 0.5) * 0.3 * fine; let crack = smoothstep(0.012, 0.0, abs(noise2(q * 0.42 + 11.0) - 0.5)) * smoothstep(0.45, 0.6, noise2(q * 0.2)); o.hue *= 1.0 - 0.45 * crack;
  var paint = 0.0; if (!round) { let deep = select(0.0, 5.0, size.y >= 5.0); let two = size.y >= 7.7; let rear = size.y - abs(q.y); let stands = deep > 0.0 && rear < deep && rear > 0.35 && (two || q.y > 0.0); let count = floor((size.x * 2.0 - 0.8) / 2.6); let x = q.x + count * 1.3; let k = floor(x / 2.6 + 0.5); if (stands && k >= 0.0 && k <= count) { paint = drawn(x - k * 2.6, 0.11, px); } let oil = smoothstep(0.62, 0.75, noise2(vec2f(k * 7.0, 3.0) + vec2f(x - (k + 0.5) * 2.6, rear) * 1.1)); if (stands) { o.hue *= 1.0 - 0.4 * oil; } } else { paint = drawn(rim - 0.6, 0.11, px); }
  let worn = smoothstep(0.25, 0.5, noise2(q * 5.0) * 0.6 + noise2(q * 31.0) * 0.4); o.hue = mix(o.hue, vec3f(0.72, 0.71, 0.67), paint * (0.55 + 0.45 * worn)); if (rim < 0.16) { o.hue = vec3f(0.42, 0.41, 0.39) * (0.8 + 0.4 * n); } return o;
#elif PAVE == 3
  let wide = 0.6; let c = floor(q / wide); let p = q - (c + 0.5) * wide; let d = stoneIn(p, vec2f(wide * 0.5) - 0.012, 0.02); let inn = smoothstep(0.0, 0.004 + px * 0.6, d); let step_ = floor(m.uBeat); let f = fract(m.uBeat); let ring = floor(length(c + 0.5) - step_ * 1.0); let mode = u32(step_ / 8.0) % 3u; var h = hash23(c + vec2f(step_ * 1.7, step_ * 0.9)); if (mode == 1u) { h = vec3f(hash11(ring), h.y, 0.3); } if (mode == 2u) { h = vec3f(fract((c.x + c.y + step_) * 0.125), h.y, select(0.9, 0.2, (i32(c.x + c.y + step_) & 1) == 0)); }
  let tone = 0.5 + 0.5 * cos(6.2831853 * (h.x * 0.8 + vec3f(0.0, 0.33, 0.67))); let lit = select(0.12, 0.35 + 0.65 * (1.0 - f) * (1.0 - f), h.z < 0.72); let glassy = 1.0 - smoothstep(0.1, 0.42, length(p)) * 0.55; let own = mix(tone * tone, hue * (0.35 + 0.65 * h.y), 0.35); o.hue = mix(vec3f(0.018), own * 0.12, inn); o.glow = own * (lit * glassy * inn * mix(0.55, 1.25, g.white)); o.rough = mix(0.4, 0.12, inn); o.shiny = inn; if (rim < 0.1) { o.hue = vec3f(0.35); o.glow = vec3f(0); o.shiny = 0.0; } return o;
#else
  let n = noise2(q * 0.8) * 0.6 + noise2(q * 7.0) * 0.4; let fine = smoothstep(0.02, 0.003, px); let off = select(min(1.6, size.y * 0.16), 0.8, round); let within = rim > off; o.hue = select(hue * vec3f(0.5, 0.92, 0.62), hue, within) * (0.86 + 0.28 * n) * (1.0 + (hash21(floor(q * 120.0)) - 0.5) * 0.25 * fine); o.rough = 0.88; o.bump = (vec2f(noise2(q * 80.0), noise2(q * 80.0 + 9.0)) - 0.5) * 0.12 * fine;
  var line = drawn(rim - off, 0.07, px) * step(off - 0.1, rim); let ringed = drawn(r - 1.8, 0.07, px); if (round) { line = max(line, max(ringed, drawn(q.x, 0.07, px) * step(off, rim))); } else { let hx = size.x - off; let hy = size.y - off; line = max(line, max(drawn(q.x, 0.07, px) * step(off, rim), ringed)); let e = vec2f(hx - abs(q.x), abs(q.y)); let bw = min(5.8, hx * 0.42); let bh = min(2.45, hy * 0.45); if (within) { line = max(line, max(drawn(e.x - bw, 0.07, px) * step(e.y, bh), drawn(e.y - bh, 0.07, px) * step(e.x, bw))); line = max(line, drawn(length(e - vec2f(bw, 0.0)) - 1.8, 0.07, px) * step(bw, e.x)); } }
  o.hue = mix(o.hue, vec3f(0.82, 0.82, 0.8) * (0.9 + 0.15 * n), line * 0.92); return o;
#endif
}
fn round_(x: f32) -> f32 { return floor(x + 0.5); }
fn pow5(x: f32) -> f32 { return x * x * x * x * x; }`,
  surface: `if (spot.flat.y > 0.5) { let o = laid(v.lie.xz, spot.perPixel * 0.5); s.albedo = o.hue; s.rough = o.rough; s.glow += o.glow; s.coat = o.shiny; s.coatRough = 0.06; let b = vec2f(o.bump.x * m.uTurn.x + o.bump.y * m.uTurn.y, -o.bump.x * m.uTurn.y + o.bump.y * m.uTurn.x); s.normal = normalize(s.normal + vec3f(b.x, 0.0, b.y)); }
  else { s.albedo = m.uHue * select(0.55, 0.4, PAVED_DARK) * (0.8 + 0.4 * noise2(vec2f(v.lie.x + v.lie.z, v.lie.y * 6.0) * 4.0)); }`.replace('PAVED_DARK', look === 0 ? 'false' : 'true'),
})

function lay(g: Game, what: string, o: PaveOptions): Entity | undefined {
  check(o, 'PaveOptions', 'g.pave'); const name = (KINDS as Record<string, Kind>)[what] || what === 'earth' ? what : ALSO[String(what).toLowerCase()] ?? what, K = (KINDS as Record<string, Kind | undefined>)[name], own = !K && name !== 'earth'
  if (own && !g.assets.has('material', name)) fail(`g.pave('${what}'): there is no such ground.`, `${suggest(String(what), [...Object.keys(KINDS), 'earth', ...Object.keys(ALSO)])} Choose one of: ${[...Object.keys(KINDS), 'earth'].join(', ')}; or a surface of the library: g.pave('cobblestone_fan', { r: 8 }).`); if (o.r !== undefined && !(o.r > 0)) fail(`g.pave('${what}'): r is ${o.r}.`, 'Give metres from the middle to the edge: { at: [0, 20], r: 12 }.')
  const at = toVec(o.at ?? [0, 0], new Vector3(), undefined, 'g.pave'), size = o.size ?? (o.r === undefined ? K?.size : undefined), r = o.r ?? 8, half: [number, number] | undefined = size && [size[0] / 2, size[1] / 2], rot = o.rot ?? 0, { land } = g, explicit = Array.isArray(o.at) && o.at.length === 3
  if (name === 'earth') { if (!land) fail("g.pave('earth') bares the ground of a landscape, and there is none.", "Make one first with g.world(), or lay something that stands by itself: g.pave('square', { r: 8 })."); land.lay(at, r, half, rot, true, o.height); return undefined }
  const base = land ? land.lay(at, r, half, rot, false, o.height ?? (explicit ? at.y : undefined)) : explicit ? at.y : g.groundAt(at.x, at.z), high = o.high ?? K?.high ?? 0.06, thick = high + 0.5, geo = half ? new BoxGeometry(half[0] * 2, thick, half[1] * 2) : new CylinderGeometry(r, r, thick, 96); geo.translate(0, -thick / 2, 0)
  let mat: Material; if (K) mat = hook(new MeshPhysicalMaterial({ name: `paved ${name}`, roughness: K.rough, metalness: 0 }), { ...LAID(K.look), uniforms: { uPave: { value: new Vector4(half ? half[0] : r, half ? half[1] : 0, 0, 0) }, uTurn: { value: new Vector4(Math.cos(rot), Math.sin(rot), 0, 0) }, uHue: { value: new Vector3().setFromColor(toColor(o.color ?? K.color, _c)) }, uBeat: beat } })
  else { mat = g.mat(name) as Material; const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), uv = geo.getAttribute('uv'); for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.5) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2) }
  const mesh = new Mesh(geo, mat); mesh.name = `paved ${name}`; const e = g.add(mesh, { pos: [at.x, base + high, at.z], rot, body: 'static', shape: 'mesh', shadow: high > 0.15 }); e.data.surface = K?.sound ?? 'stone'; if (land) { const l: Laid = { x: at.x, z: at.z, r, half, rot, sound: K?.sound ?? 'stone', color: o.color === undefined ? K?.color ?? '#8d877c' : `#${toColor(o.color, _c).getHexString()}` }; land.laid.push(l); e.on('remove', () => { land.laid.splice(land.laid.indexOf(l), 1); land.redraw() }) } return e
}

declare module '../game' {
  interface Game {
    /**
     * Lays a ground in one word: g.pave('square', { at: [0, 20], r: 12 }), 'deck' (boards), 'carpark' (asphalt with bays), 'dancefloor' (tiles that light up to the music), 'court' (lines for ball games), 'earth' (bare trodden ground), or a surface of the library.
     * Round with r, a rectangle with size: [w, d]. In a landscape it makes the ground level first, and nothing grows there. Gives back what was laid; its top lies at .pos.
     */
    pave(what: PaveKind | (string & {}), o?: PaveOptions): Entity
  }
}
export const pavePlugin: Plugin = {
  name: 'pave',
  install(g) { g.pave = (what, o = {}) => lay(g, what, o) as Entity },
  frame(g) { beat.value = g.music?.beat || g.clock.time * 2 },
}
