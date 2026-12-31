// How regions look: the part 'veil' of the shader library. Everything that takes light asks it for the place where it stands (cover in gpu/parts.ts), grass and leaves for the place where they are rooted. The numbers are those of the rules
// (cells.ts), laid out evenly from place to place; what is finer than that, the fringe of an edge, crystals, embers, veins, is painted here.
import { part } from '../../gpu/wgsl'
import { COVER, LEAF } from '../../gpu/book'
import { ROUND, SIDE } from './cells'
import { FIRST, ROW } from './looks'

/** Words of a square: a row and a column of its neighbours are in it as well. */ export const EDGE = SIDE + 1
/** Ticks of the clock of the edges in a second. */ const TICKS = 7.5
part('veilLight', /* wgsl */`
/// What a region leaves of the light of the sun and of the sky: shade() asks. The dents of feet write here as well.
var<private> sunLeft: f32 = 1.0; var<private> skyLeft: vec3f = vec3f(1);
/// How much of the snow that has fallen a region has left on what grows there.
var<private> snowLeft: f32 = 1.0;
/// How much of the rim of light is left that a look draws round things: on what is black it would lie like a haze.
var<private> rimLeft: f32 = 1.0;
`)
part('veil', /* wgsl */`
#include globals, maths, noise, book, veilLight
fn veilRow(v: u32, k: u32) -> vec4f { return bookRow(${FIRST}u + v * ${ROW}u + k * 4u); }
fn veils() -> u32 { return u32(bookFloat(0u)); }
/// What stands at one place: how much, how warm its edge still is where it came and where it went, and whether it is going (1) or coming (0).
fn veilPoint(w: u32, cool: vec2f) -> vec4f {
  let code = f32((w >> 12u) & 255u); let a = f32(w & 4095u) / 4095.0; let goes = f32((w >> 21u) & 1u); if (code < 0.5) { return vec4f(a, 0, 0, goes); }
  let age = bookFloat(1u) - code; let h = age - ${ROUND}.0 * floor(age / ${ROUND}.0); if (((w >> 20u) & 1u) == 0u) { return vec4f(a, exp2(-h / (${TICKS} * cool.x)), 0, goes); } return vec4f(a, 0, exp2(-h / (${TICKS} * cool.y)), goes);
}
/// The same anywhere on the land, evenly from place to place.
fn veilAt(v: u32, p: vec2f) -> vec4f {
  let r = veilRow(v, 0u); let more = veilRow(v, 1u); let u = (p - r.xy) * r.z - 0.5; let t = floor(u / ${SIDE}.0); if (min(t.x, t.y) < 0.0 || max(t.x, t.y) >= r.w) { return vec4f(more.y, 0, 0, 0); }
  let e = bookWord(u32(more.x) + u32(t.x + t.y * r.w)); if (e < 8388608u) { return vec4f(f32(e & 4095u) / 4095.0, 0, 0, f32(e >> 21u)); }
  let q = u - t * ${SIDE}.0; let i = floor(q); let f = q - i; let at = ${COVER}u + (e - 8388608u) * ${LEAF}u + u32(i.x) + u32(i.y) * ${EDGE}u; let cool = veilRow(v, 2u).yz;
  return mix(mix(veilPoint(bookWord(at), cool), veilPoint(bookWord(at + 1u), cool), f.x), mix(veilPoint(bookWord(at + ${EDGE}u), cool), veilPoint(bookWord(at + ${EDGE + 1}u), cool), f.x), f.y);
}
/// How much of an edge that brings it is at a place, 0 to 1, as the rules ask it (Cells.edge): all of it where it has just come, nothing any more after so many seconds.
fn veilEdge(v: u32, p: vec2f, long: f32) -> f32 {
  let r = veilRow(v, 0u); let u = (p - r.xy) * r.z - 0.5; let t = floor(u / ${SIDE}.0); if (min(t.x, t.y) < 0.0 || max(t.x, t.y) >= r.w) { return 0.0; } let e = bookWord(u32(veilRow(v, 1u).x) + u32(t.x + t.y * r.w)); if (e < 8388608u) { return 0.0; }
  let q = u - t * ${SIDE}.0; let i = floor(q); let f = q - i; let at = ${COVER}u + (e - 8388608u) * ${LEAF}u + u32(i.x) + u32(i.y) * ${EDGE}u; var h = 0.0;
  for (var k = 0u; k < 4u; k++) { let w = bookWord(at + (k & 1u) + (k >> 1u) * ${EDGE}u); let code = f32((w >> 12u) & 255u); if (code < 0.5 || ((w >> 20u) & 1u) == 1u) { continue; } let age = bookFloat(1u) - code; h += max(0.0, 1.0 - (age - ${ROUND}.0 * floor(age / ${ROUND}.0)) / (${TICKS} * long)) * select(1.0 - f.x, f.x, (k & 1u) == 1u) * select(1.0 - f.y, f.y, k > 1u); }
  return h;
}
/// The same at a height: other storeys, and what lies under or over it, have none.
fn veilHere(v: u32, p: vec3f) -> vec4f { if (p.y < veilRow(v, 1u).w || p.y > veilRow(v, 2u).x) { return vec4f(0); } return veilAt(v, p.xz); }
/// How far something has changed that is rooted somewhere, a tree say, from what is at its root (x): all of it together, and never faster than in a second or so, however fast an edge goes by. Else a wood would burn, and be green again, between two blinks.
fn veilRooted(v: u32, x: vec4f) -> f32 {
  var p = select(saturate((x.x - 0.35) / 0.65), select(1.4 * x.x, 0.4 + 0.6 * x.x, x.x > 0.5), x.w > 0.5); let cool = veilRow(v, 2u).yz;
  if (x.y > 0.002) { p = min(p, 0.23 - log2(x.y) * cool.x / 1.6); } if (x.z > 0.002) { p = max(p, 0.7 + log2(x.z) * cool.y / 1.6); } return p;
}
/// How young the leaves are at a place in a crown: 1 a bud, 0 grown; and whether they have only just come back: such leaves have nothing of the region on them.
var<private> bud: f32 = 0.0; var<private> anew: f32 = 0.0;
/// Where an amount shows: nowhere at 0, everywhere at 1, and in between in patches that grow together. n: the noise that shapes them, w: how soft they end.
fn veilMask(a: f32, n: f32, w: f32) -> f32 { return smoothstep(n - w, n + w, a * (1.0 + 2.0 * w) - w); }
/// Soft patches of two sizes. per: how much of the pattern a pixel covers: from afar one sees their mean.
fn veilPatches(q: vec2f, per: f32) -> vec2f { return textureSampleLevel(cloudMap, softAll, q, log2(max(per * 256.0, 1.0))).gb; }
/// Points strewn over a plane: how far to the nearest, how much farther to the next, and a number of its own.
fn veilCells(x: vec2f) -> vec3f {
  let i = floor(x); let f = x - i; var a = 9.0; var b = 9.0; var id = 0.0; for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) { let o = vec2f(f32(k), f32(y)); let h = hash23(i + o); let r = o + 0.5 + (h.xy - 0.5) * 0.9 - f; let d = dot(r, r); if (d < a) { b = a; a = d; id = h.z; } else if (d < b) { b = d; } } } return vec3f(sqrt(a), sqrt(b) - sqrt(a), id);
}
/// Only the darkness of a region: for people, and for whatever has its colours from somewhere else.
fn veilShade(at: vec3f) { for (var v = 0u; v < veils(); v++) { let k = veilRow(v, 11u); if (k.y <= 0.0) { continue; } let m = k.y * smoothstep(0.08, 0.92, veilHere(v, at).x); sunLeft *= 1.0 - 0.985 * m; skyLeft *= mix(vec3f(1), vec3f(0.05, 0.065, 0.12), m); } }
`)
/** For what has leaves: how much of them is left at a place in the crown (a), for a tree changes as a whole, by the ground that it is rooted in, and the glow of those that are just going (rgb). Where the region goes they come back without any, here one and there one: bud says how young they are. */
part('leaving', /* wgsl */`
#if VEIL
#include veil, object
#endif
fn leavesLeft(id: u32, at: vec3f) -> vec4f {
  let root = whereIs(id); var left = 1.0; var glow = vec3f(0); bud = 0.0; anew = 0.0; for (var v = 0u; v < veils(); v++) {
    let few = veilRow(v, 9u).w; let melts = veilRow(v, 11u).w * step(1e-3, g.cover.x); if (few > 0.99 && melts <= 0.0) { continue; } let x = veilHere(v, root); if (x.x + x.z <= 0.0) { continue; } let p = veilRooted(v, x); snowLeft *= 1.0 - melts * p; if (few > 0.99) { continue; } let lost = 1.0 - few;
    let h = veilPatches(at.xz * 0.13 + root.xz * 0.37, 0.0) + veilPatches(vec2f(at.x * 0.7 - at.z * 0.7, at.y) * 0.17 + root.zx * 0.31, 0.0); let n = clamp((h.x * 0.35 + h.y * 0.65 - 1.0) * 1.7 + 0.5, 0.02, 0.98);
    if (x.w < 0.5) { let gone = veilMask(p * lost, n, 0.05); left *= 1.0 - gone; glow += veilRow(v, 6u).rgb * (gone * (1.0 - gone) * 4.0 * smoothstep(0.05, 0.5, x.y) * lost); continue; }
    let bare = veilMask(lost, n, 0.05); let first = 1.02 - 0.55 * n / max(lost, 0.05); let open = smoothstep(first, first - 0.36, p); left *= 1.0 - bare * step(open, 0.01); bud = max(bud, bare * (1.0 - open)); anew = max(anew, bare);
  } return vec4f(glow, left);
}
/// How far a crown whose leaves come back is still drawn in towards its branches: 1 all the way. It grows outwards from them.
fn drawnIn(id: u32) -> f32 { let root = whereIs(id); var k = 0.0; for (var v = 0u; v < veils(); v++) { let few = veilRow(v, 9u).w; if (few > 0.99) { continue; } let x = veilHere(v, root); if (x.w > 0.5) { k = max(k, veilRooted(v, x) * (1.0 - few)); } } return k; }
`)
part('veiled', /* wgsl */`
#include veil, shade, paint, open, object
/// Lays all regions of the land on a surface, the oldest first. What is rooted somewhere (leaves, bark) goes by that place as a whole, everything else by the place where it is seen; walls ask a hand's breadth before them.
fn veiled(surface: Surface, p: Spot, id: u32) -> Surface {
  var s = surface; let up = p.flat.y; let wall = smoothstep(0.62, 0.42, abs(up));
  let stood = vec2f(p.at.x * 0.8 + p.at.z * 0.9, p.at.y);
#if THIN // askew, for leaves lie every way, and on none of them may it be drawn out to stripes
  let q = whereIs(id).xz; let c = stood + vec2f(0, (p.at.x - p.at.z) * 0.45);
#else
  let q = p.at.xz + p.flat.xz * (0.3 * wall); let c = mix(p.at.xz, stood, step(0.5, wall));
#endif
  let fine = smoothstep(0.05, 0.008, p.perPixel); var there = false; var n = vec3f(0.5);
  for (var v = 0u; v < veils(); v++) {
    let more = veilRow(v, 1u); let cool = veilRow(v, 2u); if (p.at.y < more.w || p.at.y > cool.x) { continue; } var x = veilAt(v, q); if (x.x + x.y + x.z < 0.002) { continue; } let last = veilRow(v, 11u); if (last.z > 0.5) { x = vec4f(x.xyz * openOver(p.at, up), x.w); } // what falls from the sky does not lie under a roof, nor on warm earth
    if (!there) { there = true; let per = p.perPixel; let a = veilPatches(c * 0.041, per * 0.041); let b = veilPatches(c * 0.23 + 0.37, per * 0.23); let d = veilPatches(c * 1.31 + 0.71, per * 1.31); n = clamp(vec3f(a.x * 0.6 + a.y * 0.4, b.x * 0.55 + b.y * 0.45, d.x * 0.5 + d.y * 0.5) * 2.1 - 0.55, vec3f(0.02), vec3f(0.98)); }
    let kind = u32(more.z); let e = veilRow(v, 5u); let lid = veilRow(v, 3u); let dye = veilRow(v, 4u); var how = n.x * 0.42 + n.y * 0.38 + n.z * 0.2; var soft = 0.09; var line = 0.0; var cells = vec3f(1);
    if (kind == 2u) { line = pow4(1.0 - abs(2.0 * fract(n.y * 1.7 + n.z * 0.5) - 1.0)); how = mix(how, 1.0 - line, 0.35); soft = 0.05; } // needles run ahead of the ice
    else if (kind == 3u) { cells = veilCells(c * 1.8 + (n.yz - 0.5) * 1.3); how = mix(how, cells.z, 0.25); soft = 0.045; }
    else if (kind == 5u) { line = mix(0.22, 1.0 - smoothstep(0.0, 0.16, abs(n.y - 0.5 + (n.x - 0.5) * 0.5)), smoothstep(0.16, 0.03, p.perPixel)); how = mix(how, 1.0 - line, 0.5); }
#if THIN // from the foot to the crown, on the way there and on the way back
    let high = clamp(saturate((p.at.y - whereIs(id).y) * 0.11) * 0.64 + (n.y * 0.6 + n.z * 0.4) * 0.36, 0.06, 0.94); let m = veilMask(veilRooted(v, x), select(high, 1.0 - high, x.w > 0.5), 0.06) * (1.0 - anew);
#else
    let m = veilMask(x.x, clamp(how, 0.02, 0.98), soft);
#endif
    let rim = m * (1.0 - m) * 4.0; let base = s.albedo; let l = lum(base); var c1 = max(mix(vec3f(l), base, e.x), vec3f(0)) * e.y; c1 = mix(c1, tinted(c1, dye.rgb), dye.a); var hides = 0.0; var over = lid.rgb; var glow = vec3f(0); var rough = e.z; var flatter = 0.0; var waves = vec2f(0); var spark = 0.0;
#if THIN
    let leaf = veilRow(v, 10u); c1 = mix(c1, leaf.rgb * (0.45 + 1.1 * l / (l + 0.1)), leaf.a * smoothstep(0.15, 0.35, s.leaf)); hides = lid.a * smoothstep(0.35, 0.95, up) * 0.6 * step(f32(kind), 2.5); // bark is no leaf
    let vein = pow4(1.0 - abs(2.0 * fract(n.y * 1.7 + n.z * 0.5) - 1.0)) * rim; glow = (veilRow(v, 6u).rgb * x.y * 0.2 + veilRow(v, 7u).rgb * x.z * 0.3) * vein; // light runs up in thin lines, as it does over the ground
#else
    let lies = smoothstep(0.0, 0.3, up * 1.5 - 1.3 + x.x * 0.85 + (n.y - 0.5) * 0.4); hides = lid.a * mix(1.0, lies, e.w);
    if (kind == 1u) { over *= 0.84 + 0.3 * n.y - 0.1 * n.z * fine; over = mix(over, over * vec3f(0.86, 0.94, 1.08), (1.0 - n.x) * 0.6 * step(0.7, lid.b)); flatter = 0.92;
#if SOFT // it lies in soft waves, and new snow sparkles
      if (fine > 0.0 && up > 0.3) { let at = c * 0.23 + 0.37; let h = veilPatches(at, 0.0).x; waves = vec2f(veilPatches(at + vec2f(0.016, 0), 0.0).x - h, veilPatches(at + vec2f(0, 0.016), 0.0).x - h) * -1.1; if (lid.b > 0.7) { let g1 = hash23(floor(p.at.xz * 130.0)); let turned = normalize(vec3f(g1.x - 0.5, 0.35, g1.y - 0.5)); spark = step(0.9965, dot(turned, normalize(p.view + g.sunDir))) * step(0.5, g1.z) * smoothstep(0.012, 0.003, p.perPixel); } }
#endif
    }
    else if (kind == 2u) { let web = pow4(1.0 - abs(2.0 * fract(n.z * 2.0 + n.y) - 1.0)); hides *= min(0.3 + 0.6 * max(line, web * fine) + 0.3 * lies + 0.25 * (n.x - 0.5), 1.0); over *= 0.86 + 0.22 * n.z; flatter = 0.2; }
    else if (kind == 3u) { // what can burn is charred and cracks open; stone, plaster and metal keep their colour under the soot that climbs up from their foot; and no window shines any more
#if OWN_SHORE
      let feeds = 1.0;
#else
      let feeds = smoothstep(0.52, 0.74, 1.0 - min(base.x, min(base.y, base.z)) / max(max3(base), 1e-3)) * (1.0 - saturate(s.metal * 1.6));
#endif
      s.glow *= 1.0 - 0.97 * m; let gap = 1.0 - smoothstep(0.0, 0.035 + 0.05 * n.z * n.y, cells.y); over = mix(over * mix(1.15, 0.6 + 1.2 * cells.z, smoothstep(0.12, 0.02, p.perPixel)), vec3f(0.17, 0.162, 0.155), smoothstep(0.52, 0.86, n.x * 0.42 + n.y * 0.4 + n.z * 0.18) * 0.62 * lies); over *= 1.0 - 0.7 * gap; glow = veilRow(v, 6u).rgb * x.y * (rim * x.y * mix(0.9, 0.4, smoothstep(0.02, 0.1, p.perPixel)) + gap * m * smoothstep(0.35, 0.8, n.y * 0.6 + x.y * 0.5) * (0.6 + 0.4 * sin(g.time * 5.0 + cells.z * 40.0))) * feeds;
      if (feeds < 1.0) { let tongue = veilPatches(vec2f(stood.x * 0.31, p.at.y * 0.05), p.perPixel * 0.31).x + 0.5 * n.z; let soot = smoothstep(0.0, 1.0, mix(1.35 - 0.34 * (p.at.y - whereIs(id).y) + (tongue - 0.75) * 2.6, n.x * 0.8 + n.y * 0.7 - 0.1, smoothstep(0.35, 0.7, abs(up)))); let stained = base * mix(vec3f(0.74, 0.7, 0.66), vec3f(0.075, 0.066, 0.06), soot); c1 = mix(stained, c1, feeds); over = mix(stained, over, feeds); }
    }
    else if (kind == 4u) { cells = veilCells(c * 0.9 + (n.yz - 0.5) * 0.5); let gap = 1.0 - smoothstep(0.015, 0.06, cells.y); over *= 0.8 + 0.35 * cells.z; hides *= 0.72 + 0.28 * n.y; let deep = gap * lies * fine * smoothstep(0.3, 0.6, n.x * 0.5 + n.y * 0.5); c1 *= 1.0 - 0.75 * deep; over *= 1.0 - 0.75 * deep; }
    else if (kind == 5u) { let beat = 0.55 + 0.45 * sin(g.time * 1.7 - n.x * 14.0 + p.at.y); over *= 0.6 + 1.1 * line + 0.3 * n.z; glow = veilRow(v, 6u).rgb * (pow4(line) * m * beat * max(cool.w * 0.35, x.y * 0.6)); rough = mix(0.75, e.z, line); }
    else if (kind == 6u) { let clump = veilCells(c * 3.1); over *= (0.62 + 0.55 * n.z) * (0.75 + 0.5 * (1.0 - clump.x)); over = mix(over, over * vec3f(1.5, 1.3, 0.6), smoothstep(0.5, 0.95, n.x) * 0.5); let bloom = step(0.93, clump.z) * smoothstep(0.24, 0.15, clump.x) * lies * fine; over = mix(over, mix(vec3f(0.95, 0.85, 0.35), vec3f(0.95, 0.9, 0.95), step(0.965, clump.z)), bloom); hides *= mix(0.55, 1.0, lies); }
    if (kind != 3u && kind != 5u) { glow = veilRow(v, 6u).rgb * (rim * x.y * 0.5); } glow += veilRow(v, 7u).rgb * (rim * x.z * 0.8);
#endif
    c1 = mix(c1, over, hides); s.albedo = mix(base, c1, m); rimLeft *= mix(1.0, saturate(0.1 + 3.0 * lum(c1)), m); s.glow += glow; s.ao = mix(s.ao, 1.0, hides * m * 0.4);
    if (s.matt < 0.5) { s.rough = mix(s.rough, mix(s.rough, rough, 0.3 + 0.7 * hides), m); s.metal *= 1.0 - m * hides; s.coat *= 1.0 - m * hides; } s.normal = normalize(mix(s.normal, p.flat, m * hides * flatter) + vec3f(waves.x, 0, waves.y) * (m * hides)); s.glow += g.sunColor * (spark * m * hides * 0.6 * g.white);
    let k = last.y * smoothstep(0.08, 0.92, x.x); if (k > 0.0) { sunLeft *= 1.0 - 0.985 * k; skyLeft *= mix(vec3f(1), vec3f(0.05, 0.065, 0.12), k); }
  }
  return s;
}
`)
/** Regions on water: frost turns it to ice, night darkens it, all others give it their colour. */
part('frozen', /* wgsl */`
#include veil
#if PRINTS
#include prints
#endif
/// How far the water is frozen at a place, 0 to 1.
fn frozenAt(p: vec3f) -> f32 { var f = 0.0; for (var v = 0u; v < veils(); v++) { let k = bookFloat(${FIRST}u + v * ${ROW}u + 48u); if (k > 0.0) { f = max(f, veilHere(v, p).x); } } return f; }
/// What becomes of the colour of the water, and how much of it is ice (a). light: what falls on it, per: metres that a pixel covers.
fn onWater(was: vec4f, at: vec3f, light: vec3f, px: vec2f, per: f32) -> vec4f {
  let q = at.xz;
  var c = was.rgb; var ice = 0.0; for (var v = 0u; v < veils(); v++) {
    let x = veilHere(v, at); if (x.x + x.y + x.z < 0.002) { continue; } let last = veilRow(v, 11u); c *= mix(vec3f(1), vec3f(0.05, 0.065, 0.12), last.y * smoothstep(0.08, 0.92, x.x)); if (last.y > 0.5) { continue; }
    if (bookFloat(${FIRST}u + v * ${ROW}u + 48u) <= 0.0) { let dye = veilRow(v, 4u); c = mix(c, dye.rgb * lum(c) / max(lum(dye.rgb), 0.05), dye.a * 0.8 * smoothstep(0.1, 0.8, x.x)); continue; }
    let a = veilPatches(q * 0.041, per * 0.041); let b = veilPatches(q * 0.23 + 0.37, per * 0.23); let d = veilPatches(q * 1.31 + 0.71, per * 1.31); let n = clamp(vec3f(a.x * 0.6 + a.y * 0.4, b.x * 0.55 + b.y * 0.45, d.x * 0.5 + d.y * 0.5) * 2.1 - 0.55, vec3f(0.02), vec3f(0.98));
    let fine = smoothstep(0.08, 0.01, per); let needle = pow4(1.0 - abs(2.0 * fract(n.y * 1.7 + n.z * 0.5) - 1.0)); let plate = veilCells(q * 0.21 + (n.yz - 0.5) * 0.35); let split = veilCells(q * 1.15 + (n.yz - 0.5) * 0.4); let grows = x.y * step(x.z, x.y); // it closes with needles, and breaks up into floes
    let m = veilMask(smoothstep(mix(0.02, 0.22, grows), 0.68, x.x), clamp(mix(mix(n.x * 0.5 + n.y * 0.5, split.z, 0.72), mix(n.y, 1.0 - needle, 0.5), grows), 0.02, 0.98), mix(0.02, 0.07, grows)) * mix(smoothstep(0.0, 0.05, split.y + smoothstep(0.62, 0.8, x.x)), 1.0, grows); let crack = (1.0 - smoothstep(0.0, 0.012 + 0.02 * n.z, plate.y)) * 0.85 + (1.0 - smoothstep(0.0, 0.02, split.y)) * 0.3 * step(0.5, n.x);
    let deep = f32(veilRow(v, 1u).z == 1.0) * 0.42; /* under snow hardly any of it is bare */ let blown = smoothstep(0.5 - deep, 0.85 - deep, n.x * 0.55 + n.y * 0.45); var body = mix(vec3f(0.1, 0.26, 0.36), vec3f(0.36, 0.56, 0.68), clamp(0.15 + 0.6 * n.y + 0.35 * plate.z, 0.0, 1.0)); body = mix(body, vec3f(0.85, 0.93, 1.0), max(crack * fine, blown * 0.8)); let rim = m * (1.0 - m) * 4.0;
    c = mix(c, body * light, m) + (veilRow(v, 6u).rgb * x.y + veilRow(v, 7u).rgb * x.z) * (rim * 0.5) + light * rim * 0.12; ice = max(ice, m * (1.0 - 0.6 * blown));
  }
#if PRINTS // feet have been on the snow that lies there
  if (ice > 0.0) { let e = printAt(at); if (e.w >= 0.0) { c *= 1.0 - 0.45 * smoothstep(0.5, 0.62, e.x) - 0.1 * smoothstep(0.1, 0.45, e.x); } }
#endif
  return vec4f(c, ice);
}
`)
