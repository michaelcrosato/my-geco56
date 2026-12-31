// Leaves of the photo-scanned trees: light shines through them, crowns shade as soft volumes, and edges stay full from afar.
import { DoubleSide, MeshLambertMaterial, type Material, type MeshStandardMaterial } from 'three'
import { hook, type Hook } from '../gpu/shader'

/** Moves whatever has the attribute gSway (0 at the root, 1 at the tip) with the wind. bend: grass, which also makes way for things that walk through it. */
export function sway<M extends Material>(m: M, strength: number, bend = false): M { const key = `${strength}${bend}`; let h = WINDS.get(key); if (!h) WINDS.set(key, h = { name: 'wind', flags: { WIND: String(strength.toFixed(2)), ...(bend ? { BEND: 1 } : {}) } }); return hook(m, h) }
const WINDS = new Map<string, Hook>()

const LEAF: Hook = {
  name: 'leaf', flags: { OWN_MAP: 1, ONE_FACE: 1, LEAFY: 1 }, vary: 'lift: f32', defs: '#include leaving, season',
  vertex: 'v.lift = min(1.0, 0.25 * length(p));',
  surface: /* wgsl */`
    let t = textureSample(map, mapS, uv); let q = uv * vec2f(textureDimensions(map)); let dx = dpdx(q); let dy = dpdy(q); let lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); var a = t.a * (1.0 + lod * 0.07); // far leaves are thinner in the picture than they look
#if VEIL
    let left = leavesLeft(v.id, v.at); a *= left.a * (1.0 - 0.55 * bud); s.glow += left.rgb; // young leaves are thin, and pale
#endif
#if A2C
    a = clamp((a - 0.42) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.02) { discard; }
#endif
    s.albedo *= t.rgb; s.alpha *= a;
#if VEIL
    s.albedo = mix(s.albedo, tinted(s.albedo, vec3f(0.42, 0.52, 0.12)), 0.7 * bud);
#endif
#if SEASON
    s.albedo = seasoned(s.albedo, fract(f32(v.id) * 0.61803));
#endif
    s.leaf = 0.75; s.wax = 0.035;
    spot.shadeAt += (g.sunDir * 0.35 + spot.flat * 0.35) * v.lift; // leaves would throw stripes of shadow on the card they lie on, so they look for shade a little nearer to the sun`,
  holes: `
#if VEIL
    s.alpha *= leavesLeft(v.id, v.at).a * (1.0 - bud);
#endif`,
}
/** Leaves cut out of a picture, as in the kits of models: one lies close behind the other, and all but the first would be in the shade. So they look for it a hand's breadth further out, on the side of the sun. */
const CARDS: Hook = { name: 'cards', surface: 'let out = normalize(v.face); spot.shadeAt += out * select(-0.1, 0.1, dot(out, g.sunDir) > 0.0);' }
export const cards = <M extends Material>(m: M): M => hook(m, CARDS)
/** Turns the plain material of a scanned tree's leaves into one that behaves like leaves. */
export function leafy(m: MeshStandardMaterial, has = { sway: true, shaded: true }): MeshLambertMaterial {
  const l = new MeshLambertMaterial({ map: m.map, normalMap: m.normalMap, color: m.color, side: DoubleSide, vertexColors: has.shaded, alphaTest: 0.4 }); l.name = m.name; l.userData = { ...m.userData, leaf: true, herb: !m.userData.leaf }; l.alphaToCoverage = true; l.normalScale.set(1.1, 1.1)
  hook(l, LEAF); return has.sway ? sway(l, 0.5) : l
}
