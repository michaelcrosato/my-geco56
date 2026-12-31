// How prints look: the part 'printed' of the shader library. The ground asks for the field of prints at its place (stamp.ts): a half is the outline of a sole, more lies within it, less around it. From that come walls, floor and the lip
// that was pushed up, so an outline is sharp from however near one looks. As prints fill up the field sinks: they close from their edges and grow shallow.
import { part } from '../../gpu/wgsl'
import { COVER, LEAF } from '../../gpu/book'

/** Metres of a tile, and places along it; with a row of its neighbours all around. */ export const TILE = 0.8, SIDE = 58, WIDE = SIDE + 2
/** Tiles after which the table begins anew. */ export const AROUND = 128
/** Where prints begin in the book, where the rows of the soils do, words of a row, and words of a tile before its field. */ export const FIRST = 464, ROWS = FIRST + 8, ROW = 8, HEAD = 16
part('prints', /* wgsl */`
#include globals, book
/// Where the tile of a place stands in the book, 0 if it has none.
fn printTile(p: vec3f, t: vec2f) -> u32 {
  let a = vec2u(vec2i(t) & vec2i(${AROUND - 1})); let w = bookWord(u32(bookFloat(${FIRST}u)) + a.x + a.y * ${AROUND}u); if (w == 0u) { return 0u; } let at = ${COVER}u + (w - 1u) * ${LEAF}u; if (bookFloat(at) != t.x || bookFloat(at + 1u) != t.y || abs(bookFloat(at + 2u) - p.y) > 1.1) { return 0u; } return at;
}
fn printLeft(at: u32) -> f32 { return exp2(bookFloat(at + 4u) - bookFloat(${FIRST + 1}u + bookWord(at + 3u))); }
fn printCell(at: u32, q: u32) -> f32 { return f32((bookWord(at + ${HEAD}u + q / 3u) >> ((q % 3u) * 8u)) & 255u) / 255.0; }
/// How deep somebody has trodden at a place, 0 to 1: for grass.
fn printHere(p: vec3f) -> f32 { let t = floor(p.xz / ${TILE}); let at = printTile(p, t); if (at == 0u) { return 0.0; } let i = vec2u(clamp((p.xz / ${TILE} - t) * ${SIDE}.0, vec2f(0), vec2f(${SIDE - 1}.0))) + 1u; return smoothstep(0.006, 0.05, printCell(at, i.y * ${WIDE}u + i.x) * printLeft(at)); }
/// The field of prints at a place (x), how it changes along a metre (yz), and in which soil they are (w, below 0: there are none).
fn printAt(p: vec3f) -> vec4f {
  let t = floor(p.xz / ${TILE}); let at = printTile(p, t); if (at == 0u) { return vec4f(0, 0, 0, -1); } let left = printLeft(at); let u = (p.xz / ${TILE} - t) * ${SIDE}.0; let i = clamp(floor(u), vec2f(0), vec2f(${SIDE - 1}.0)); let f = u - i;
  let X = vec3f(0.5 * (1.0 - f.x) * (1.0 - f.x), 0.75 - (f.x - 0.5) * (f.x - 0.5), 0.5 * f.x * f.x); let Z = vec3f(0.5 * (1.0 - f.y) * (1.0 - f.y), 0.75 - (f.y - 0.5) * (f.y - 0.5), 0.5 * f.y * f.y); let dX = vec3f(f.x - 1.0, 1.0 - 2.0 * f.x, f.x); let dZ = vec3f(f.y - 1.0, 1.0 - 2.0 * f.y, f.y);
  var h = 0.0; var d = vec2f(0); for (var z = 0u; z < 3u; z++) { for (var x = 0u; x < 3u; x++) { let v = printCell(at, (u32(i.y) + z) * ${WIDE}u + u32(i.x) + x); h += v * X[x] * Z[z]; d += v * vec2f(dX[x] * Z[z], X[x] * dZ[z]); } }
  return vec4f(h * left, d * left * ${SIDE / TILE}, f32(bookWord(at + 3u)));
}
`)
part('printed', /* wgsl */`
#include maths, prints, veilLight, paint, cover
/// Height of the ground at a value of the field, in metres. how: depth, how steep its walls are, height of its lip, how much light comes out of it.
fn printHigh(f: f32, how: vec4f) -> f32 { return how.z * smoothstep(-0.42, -0.04, f) - (how.x + how.z) * smoothstep(-0.05, how.y, f); }
/// Lays the prints of feet and wheels on a ground.
fn printed(surface: Surface, p: Spot) -> Surface {
  var s = surface; if (p.flat.y < 0.55 || p.perPixel > 0.4) { return s; } var e = printAt(p.at); if (e.w < 0.0 || e.x < 0.006) { return s; }
  let row = ${ROWS}u + u32(e.w) * ${ROW}u; let how = bookRow(row); let look = bookRow(row + 4u); let near = smoothstep(0.14, 0.03, p.perPixel); let fine = smoothstep(0.03, 0.006, p.perPixel);
  let r1 = textureSampleLevel(cloudMap, softAll, p.at.xz * 0.9, log2(max(p.perPixel * 0.9 * 256.0, 1.0))).gb - 0.5; let r2 = textureSampleLevel(cloudMap, softAll, p.at.zx * 2.7 + 0.4, log2(max(p.perPixel * 2.7 * 256.0, 1.0))).gb - 0.5; let rag = ((r1.x * 0.6 + r1.y * 0.4) * near + (r2.x + r2.y) * 0.45 * fine) * mix(0.28, 1.0, smoothstep(0.42, 0.56, e.x)); // no edge of snow or sand is a line
  let churned = smoothstep(0.02, 0.34, e.x) * smoothstep(0.4, 0.07, p.perPixel); let f = e.x * 2.0 - 1.0 + rag * smoothstep(0.05, 0.4, e.x); let within = smoothstep(0.0, how.y * 0.5, f); var at = p.at;
  if (within > 0.0 && how.x > 0.02) { at -= vec3f(p.view.x, 0, p.view.z) * (how.x * 0.55 * near / max(p.view.y, 0.3)); let below = printAt(at); if (below.w >= 0.0) { e = mix(e, below, within); } } // one looks into it from the side: the far wall is seen, and the near one is not
  let g1 = e.x * 2.0 - 1.0 + rag; let deep = within * smoothstep(-0.1, how.y, g1); let h0 = printHigh(g1 - 0.08, how); let h1 = printHigh(g1 + 0.08, how); var slope = e.yz * 2.0 * ((h1 - h0) / 0.16); let steep = length(slope); slope *= near * min(1.0, 1.1 / max(steep, 1e-4)); s.normal = normalize(s.normal - vec3f(slope.x, 0.0, slope.y) * p.flat.y);
  // Half way out to the sun: is the ground still above?
  let up = max(g.sunDir.y, 0.22); let out = printAt(at + vec3f(g.sunDir.x, 0, g.sunDir.z) * (how.x * 0.5 / up)); let shut = select(1.0, 1.0 - smoothstep(-0.1, how.y, out.x * 2.0 - 1.0 + rag), out.w >= 0.0);
  sunLeft *= 1.0 - 0.92 * deep * shut * smoothstep(0.004, 0.04, how.x); skyLeft *= 1.0 - within * min(0.5, how.x * 4.0) * (0.55 + 0.45 * deep); let tone = select(look.rgb, vec3f(1), how.w > 0.0); let stir = min(0.8, churned * (0.24 + 2.4 * how.x + 0.4 * max(0.0, r2.x + r1.y * 0.6))); s.albedo *= mix(vec3f(1), tone, max(deep, 0.7 * within)) * (1.0 + 0.35 * r2.y * fine * within) * mix(vec3f(1), tone / max3(tone), stir) * (1.0 - 0.6 * stir); s.glow += look.rgb * (how.w * (deep + 0.12 * churned) * (0.8 + 0.2 * sin(g.time * 1.9 + p.at.x * 2.3 + p.at.z * 1.7))); s.ao *= 1.0 - 0.25 * deep; if (look.w > 0.0) { s.rough = mix(s.rough, look.w, deep); }
  return s;
}
`)
