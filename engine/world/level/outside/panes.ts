// The glass of a house seen from outside. From close by one looks through it into the room that is there. From further off, where the rooms are not drawn, it shows one that is
// made up in the shader: walls, a floor, a lamp and some furniture, all with the right depth, so that nobody can tell where the change is. Curtains hang there for both, seen from within as well.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Vector4 } from 'three'
import type { Game } from '../../../game'
import { hook, type Hook } from '../../../gpu/shader'
import { cross, unit } from './solid'
import type { Pane } from './fronts'

const ROOM = /* wgsl */`#include patches, maths
/// A room that is not there. at: metres to the side of the window's middle and above the floor, d: the way one looks, along, up and in.
fn hallAt(at: vec2f, d: vec3f, tall: f32, id: f32) -> vec3f {
  let wide = 1.5 + 1.1 * fract(id * 7.13); let deep = 2.6 + 1.6 * fract(id * 3.71); let off = (fract(id * 5.37) - 0.5) * 0.8; let dx = select(d.x, 1e-4, abs(d.x) < 1e-4); let dy = select(d.y, 1e-4, abs(d.y) < 1e-4); let dz = max(d.z, 0.05);
  let tx = (select(-wide, wide, dx > 0.0) + off - at.x) / dx; let ty = (select(0.0, tall, dy > 0.0) - at.y) / dy; let tz = deep / dz; let t = min(min(max(tx, 0.0), max(ty, 0.0)), tz); let p = vec3f(at.x + dx * t, at.y + dy * t, dz * t);
  let lamp = vec3f(off, tall - 0.55, deep * 0.5); let v = lamp - p; let l2 = dot(v, v); var c = vec3f(0.6, 0.5, 0.38); // walls
  if (t == ty) { c = select(vec3f(0.24, 0.15, 0.09), vec3f(0.72, 0.66, 0.56), dy > 0.0); }
  else {
    let q = select(vec2f(p.z, p.y), vec2f(p.x - off + wide, p.y), t == tz); let n = floor(q.x / 0.9 + id * 9.0); let k = lvHash(vec2f(n, id * 31.0 + f32(t == tz))); let u = abs(fract(q.x / 0.9 + id * 9.0) - 0.5);
    c *= mix(0.8, 1.05, step(0.95, q.y)); if (k > 0.55 && u < 0.46 && q.y < 0.7 + 1.3 * fract(k * 17.0)) { c = vec3f(0.17, 0.1, 0.055) * (0.6 + 0.9 * fract(k * 41.0)) * (0.75 + 0.25 * step(0.06, abs(fract(q.y * 2.6) - 0.5))); } // cupboards and shelves
    else if (k < 0.24 && u < 0.27 && abs(q.y - 1.62) < 0.26) { c = select(vec3f(0.3, 0.2, 0.1), vec3f(0.22, 0.27, 0.26) * (0.6 + fract(k * 91.0)), u < 0.23 && abs(q.y - 1.62) < 0.22); } // a picture
  }
  var light = 1.5 / (0.7 + l2 * 0.55) + 0.16; light *= mix(0.55, 1.0, smoothstep(0.0, 0.5, min(p.y, tall - p.y) + 0.2)); var out = c * light;
  let shine = length(cross(vec3f(at, 0.0) - lamp, vec3f(dx, dy, dz))) / length(vec3f(dx, dy, dz)); return out + vec3f(2.6, 2.2, 1.7) * smoothstep(0.16, 0.1, shine) * step(length(lamp - vec3f(at, 0.0)), t * length(vec3f(dx, dy, dz)) + 0.2); // the lamp itself
}
/// Curtains drawn aside: their colour, and how much of the glass they cover. q: the place in the window, -1 to 1 across and 0 to 1 up; half: metres to its side.
fn curtainAt(q: vec2f, half: f32, id: f32) -> vec4f {
  let tied = 1.0 - 0.42 * exp(-pow2((q.y - 0.36) * 5.0)); let open = 1.0 - (0.42 - 0.2 * step(0.8, fract(id * 11.3))) * tied; let x = abs(q.x); let m = q.x * half; let fold = 0.5 + 0.5 * sin(m * 62.0 * (2.0 - tied) + sin(q.y * 4.0 + id * 30.0) * 1.2); let rail = smoothstep(0.9, 0.93, q.y + 0.012 * fold);
  let cloth = mix(mix(vec3f(0.72, 0.66, 0.55), vec3f(0.62, 0.38, 0.3), step(0.62, fract(id * 13.0))), vec3f(0.42, 0.5, 0.52), step(0.82, fract(id * 13.0))); return vec4f(cloth * (0.45 + 0.55 * fold), max(smoothstep(open - 0.015, open + 0.015, x + 0.02 * fold), rail));
}`
const GLASS: Omit<Hook, 'uniforms'> = {
  name: 'windows of a house', attrs: 'aPane: vec4f', vary: 'pane: vec4f', vertex: 'v.pane = in.aPane;', alike: true, defs: ROOM, surface: /* wgsl */`
  // pane: half its width, half its height, metres from the floor to its middle, and a chance of its own, 100 more where nobody lives behind it.
  let lit = s.albedo; let half = v.pane.x; let q = vec2f(uv.x / half, (uv.y - v.pane.z) / v.pane.y * 0.5 + 0.5); let n = select(-flat, flat, front); let t = vec3f(n.z, 0, -n.x); let attic = v.pane.w > 50.0; let id = fract(v.pane.w);
  var cloth = curtainAt(q, half, id); cloth.a *= select(m.sun.z, 0.0, attic); let night = m.sun.x;
  s.normal = normalize(flat + vec3f(lvNoise(v.at.xy * 1.7 + v.at.z) - 0.5, lvNoise(v.at.zy * 1.3 + v.at.x) - 0.5, lvNoise(v.at.xz * 1.9 + v.at.y) - 0.5) * 0.012);
  if (front) {
    let dir = -spot.view; let far = distance(v.at, g.eye); let open = select(m.house.x * smoothstep(m.house.y, m.house.y * 0.7, far), 0.0, attic); let into = vec3f(dot(dir, t), dir.y, max(-dot(dir, n), 0.02));
    s.metal = 1.0 - cloth.a; s.rough = 0.05; s.albedo = mix(vec3f(0.13, 0.16, 0.18), cloth.rgb * 0.5, cloth.a); // it mirrors the sky; what hangs right behind it takes the light of the day
    s.glow = (hallAt(uv, into, m.house.z, id) * (1.0 - open) + vec3f(1.0, 0.62, 0.28) * (0.16 * open)) * lit * (night * (1.0 - cloth.a)) + cloth.rgb * lit * vec3f(1.0, 0.8, 0.55) * (0.34 * cloth.a * night); s.alpha = max(mix(1.0, m.sun.y, open), cloth.a);
  } else { s.rough = mix(0.05, 0.9, cloth.a); s.alpha = mix(0.1, 1.0, cloth.a); s.albedo = mix(vec3f(0.02), cloth.rgb * 0.7, cloth.a); }`,
}
export class Panes {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>; /** How many of its corners are windows of rooms: those of the attic come last. */ private rooms = 0; /** Does one see the rooms behind it, from how near, and how high they are. */ readonly house = new Vector4(0, 20, 2.7, 0); /** How strongly the rooms shine, how much of them the glass hides by day, and whether curtains hang there. */ readonly sun = new Vector4(1, 0.5, 0, 0)
  constructor(readonly g: Game, readonly list: Pane[], tall: number, curtains: boolean) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], own: number[] = [], idx: number[] = []; this.house.z = tall; this.sun.z = +curtains
    for (const [k, p] of list.entries()) {
      const t = unit(cross([0, 1, 0], p.n)), at = (a: number, b: number) => { pos.push(p.at[0] + t[0] * a, p.at[1] + b, p.at[2] + t[2] * a); nor.push(...p.n); uv.push(a, p.up + b); col.push(0, 0, 0); own.push(p.w, p.h, p.up, (k * 0.618034) % 1 + (p.room < 0 ? 100 : 0)) }, i = pos.length / 3
      if (p.round) { at(0, 0); for (let k = 0; k <= 12; k++) at(Math.sin(k / 12 * 6.2832) * p.w, Math.cos(k / 12 * 6.2832) * p.w); for (let k = 0; k < 12; k++) idx.push(i, i + 2 + k, i + 1 + k) } else { at(-p.w, -p.h); at(p.w, -p.h); at(p.w, p.h); at(-p.w, p.h); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) } if (p.room >= 0) this.rooms = idx.length
    }
    const b = new BufferGeometry(); for (const [k, l, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['aPane', own, 4]] as const) b.setAttribute(k, new BufferAttribute(new Float32Array(l), n)); b.setIndex(idx)
    const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, side: 2, vertexColors: true }); m.name = 'window'; m.userData.pane = true; hook(m, { ...GLASS, uniforms: { house: { value: this.house }, sun: { value: this.sun } } }); this.mesh = new Mesh(b, m); this.mesh.name = 'windows'; this.mesh.castShadow = false; this.mesh.userData.noCollide = true; this.mesh.matrixAutoUpdate = false
  }
  /** Gives a window the light of its room. */
  light(i: number, c: Color) { const a = this.mesh.geometry.attributes.color as BufferAttribute; let k = 0; for (let q = 0; q < i; q++) k += this.list[q].round ? 14 : 4; for (let e = k + (this.list[i].round ? 14 : 4); k < e; k++) a.setXYZ(k, c.r, c.g, c.b); a.needsUpdate = true }
  /** Windows up in the roof go with it. */
  open(above: boolean) { this.mesh.geometry.setDrawRange(0, above ? this.rooms : Infinity) }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
/** All of a house in one shape of plain colours, for eyes so far away that they see no more. */
const FAR: Omit<Hook, 'uniforms'> = { name: 'far house', attrs: 'aLit: f32', vary: 'lit: f32', vertex: 'v.lit = in.aLit;', alike: true, surface: 'if (v.lit > 0.5) { s.glow = s.albedo * m.shine * 0.42; s.albedo = vec3f(0.05, 0.06, 0.07); s.rough = 0.12; }' }
export function farMaterial(shine: { value: number }): MeshStandardMaterial { const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, vertexColors: true }); m.name = 'far house'; return hook(m, { ...FAR, uniforms: { shine } }) }
