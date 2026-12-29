// The skin of everything in a level that is made in code: scanned relief, chipped paint, bare edges, rust, grain and weave, laid over
// the shapes by the metres of each piece. One picture, one more fetch or two for a pixel, no triangles.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping } from 'three'
import type { Game } from '../../game'
import { hook } from '../../gpu/shader'

const FIT = { scans: { value: blank() as DataArrayTexture }, fitted: { value: 0 } }
function blank() { const t = new DataArrayTexture(new Uint8Array(28).fill(128), 1, 1, 7); t.needsUpdate = true; return t }
/** Cuts the strip of scans into layers, once. */
function cut(g: Game) {
  if (FIT.fitted.value || !g.assets.has('texture', 'worn_scans')) return
  const strip = g.assets.texture('worn_scans'), im = strip.image as ImageBitmap, n = Math.min(im.width, g.render.quality.name === 'low' ? 256 : 512), k = Math.round(im.height / im.width), c = document.createElement('canvas'); c.width = n; c.height = n * k
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0, n, n * k); const t = new DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, n * k).data.buffer), n, n, k)
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = g.render.quality.name === 'low' ? 1 : 4; t.needsUpdate = true; FIT.scans.value.dispose(); FIT.scans.value = t; FIT.fitted.value = 1; c.width = 0; strip.spend()
}
// kind: 1 paint, 2 bare metal, 3 wood, 4 cloth, 5 leather, rubber, plastic, 6 paper, card and what has no name, 7 enamel, 8 print, 9 gloss, 10 flesh, 11 ice
const DEFS = /* wgsl */`
fn chance(q: vec2f) -> f32 { var p = fract(q * vec2f(0.3183099, 0.3678794) + 0.1); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 17.0); }
fn skin(q: vec2f, layer: i32) -> vec3f { return textureSample(scans, scansS, q, layer).rgb; }`
const SKIN = /* wgsl */`
  var c = s.albedo; var dent = vec2f(0); var rough = 0.0; var rusty = 0.0; var q = v.fit.xy;
  if (m.fitted > 0.5 && v.mat.z > -0.001 && v.mat.z < 0.01) {
    let code = floor(v.mat.y * 0.5 + 0.002); let kind = i32(wrap(code, 16.0) + 0.5); let seed = chance(vec2f(floor(code / 16.0) + 1.7, floor(v.mark * 41.0))); var wear = 0.0; let an = abs(v.n);
#if LEVEL
    wear = lvYears(v.at.xz, lvStorey(v.at.y)).x;
#endif
    let dim = v.fit.zw; let plane = dim.x > 0.0; if (!plane) { q = select(select(v.p.xy, v.p.zy, an.x > an.z), v.p.xz, an.y > an.x && an.y > an.z); }
    let w = fwidth(q); let px1 = max(max(w.x, w.y), 1e-5); let go = vec2f(seed * 7.3, seed * 3.1); let has = kind > 0;
    var e = 1.0; if (plane) { let d = min(q, dim - q); e = max(min(d.x, d.y), 0.0); let r = max(min(0.0045, min(dim.x, dim.y) * 0.22), 1e-5); dent += sign(q * 2.0 - dim) * (1.0 - smoothstep(vec2f(0), vec2f(r), d)) * 0.85 * clamp(r * 1.6 / px1, 0.0, 1.0); }
    var layer = 5; var tile = 0.55; if (kind <= 1 || kind == 7) { layer = 0; tile = 0.85; } else if (kind == 2) { layer = 1; tile = 0.6; } else if (kind == 3) { layer = 2; tile = 0.7; } else if (kind == 4) { layer = 3; tile = 0.34; } else if (kind == 5 || kind == 9) { layer = 4; tile = 0.4; } else if (kind >= 10) { layer = 6; }
    let t3 = select(vec3f(0.5), skin(q / tile + go, layer), has); let rel = t3.xy * 2.0 - 1.0; let t = t3.z - 0.5; let was = max(dot(c, vec3f(0.3, 0.55, 0.15)), 0.0);
    if (layer < 2) {
      let r = skin(q / 0.5 + go.yx, 6); let big = skin(q / 3.1 + go.yx * 1.7, 0).b; let rt = r.z - 0.5;
      if (layer == 0) {
        let en = select(1.0, 0.45, kind == 7); let near = select(0.0, 0.34 * exp(-e / 0.007) + 0.13 * exp(-e / 0.035), e < 0.2); let at = select(-1.0, (0.06 + 0.3 * wear + (0.5 - big) * 0.34 + near * (0.35 + wear)) * mix(1.0, 0.72, 1.0 - en), wear > 0.0); let edge = 0.022 + min(px1 * 1.4, 0.2); let chip = 1.0 - smoothstep(at - edge, at + edge, t3.z);
        let rim = smoothstep(0.075, 0.0, abs(t3.z - at - 0.035)) * (1.0 - chip) * step(0.0, at); // paint curls and stains where it breaks
        c *= 1.0 + rt * 0.24 + (big - 0.5) * 0.16; c = mix(c, c * vec3f(0.62, 0.47, 0.36), rim * 0.7 * en);
        var bare = mix(vec3f(0.1, 0.096, 0.092), vec3f(0.115, 0.05, 0.024), smoothstep(-0.22, 0.12, rt + (0.5 - t3.z) * 0.5)) * (1.0 + rt * 1.3) * (0.45 + 0.9 * sqrt(was)); if (en < 0.9) { bare *= 0.5; }
        c = mix(c, bare, chip); rough = mix(rt * 0.22 + (big - 0.5) * 0.12, 0.42 + rt * 0.2, chip); dent += rel * mix(0.35, 0.0, chip) * step(0.0, at) + (r.xy * 2.0 - 1.0) * mix(0.12, 0.9, chip);
        let dx = dpdx(q); let dy = dpdy(q); let hx = dpdx(chip * 0.0011); let hy = dpdy(chip * 0.0011); let det = dx.x * dy.y - dx.y * dy.x; if (abs(det) > 1e-12 && px1 < 0.004) { dent += clamp(vec2f(hx * dy.y - hy * dx.y, hy * dx.x - hx * dy.x) / det, vec2f(-1.2), vec2f(1.2)); }
      } else {
        let scratch = skin(vec2f(q.x * 0.9 + go.x, q.y * 0.06 + go.y), 2).b - 0.5; rusty = wear * smoothstep(0.62 - wear * 0.3, 0.86 - wear * 0.3, 1.0 - big * 0.75 + rt * 0.5 + select(0.0, 0.12 * exp(-e / 0.02), e < 0.1));
        c *= 1.0 + t * 0.34 + scratch * 0.2; c = mix(c, vec3f(0.105, 0.05, 0.026) * (1.0 + rt * 1.6), rusty * 0.92); rough = mix(0.1 + t * 0.24 + scratch * 0.18 + wear * 0.12, 0.5, rusty); dent += rel * 0.3 + (r.xy * 2.0 - 1.0) * rusty * 0.8;
      }
    } else if (layer == 2) {
      let worn = select(0.0, wear * exp(-e / 0.012) * smoothstep(-0.25, 0.25, t + 0.12), plane); c *= 1.0 + t * 0.85; c = mix(c, vec3f(0.42, 0.29, 0.17) * (0.55 + t) * (0.5 + sqrt(was)), worn * 0.75); dent += rel * 0.55; rough = -t * 0.35 - 0.12 + worn * 0.25;
      c *= 1.0 - wear * 0.35 * smoothstep(0.62, 0.8, skin(q * 0.31 + go.yx, 5).b);
    } else if (layer == 3) {
      let stain = skin(q / 1.9 + go, 0).b; let fold = skin(q / 1.1 + go.yx, 5); let seen = clamp(0.004 / px1, 0.0, 1.0);
      c *= 1.0 + t * 0.5 * seen + (fold.b - 0.5) * 0.3; c = mix(c, c * vec3f(0.52, 0.42, 0.3), wear * (smoothstep(0.52, 0.3, stain) * 0.75 + smoothstep(0.06, 0.0, abs(stain - 0.52)) * 0.35)); dent += rel * 0.5 * seen + (fold.xy * 2.0 - 1.0) * 0.9;
    } else if (layer == 6) {
      let stain = skin(q / 1.3 + go, 0).b; let fold = skin(q / 0.9 + go.yx, 5);
      if (kind == 10) { c = mix(c * (0.75 + t * 1.4), vec3f(0.36, 0.27, 0.2), smoothstep(0.06, 0.24, t + (stain - 0.5) * 0.3) * 0.6); dent += rel * 0.45; rough = t * 0.4; }
      else { let rime = smoothstep(0.55, 0.95, stain + (fold.b - 0.5) * 0.6) * smoothstep(0.0, 0.25, was); c = mix(c * (0.8 + t * 0.4), vec3f(0.5, 0.56, 0.6), rime * 0.4); dent += rel * 0.18 + (fold.xy * 2.0 - 1.0) * 1.1; rough = rime * 0.5 + t * 0.1; }
    } else if (layer == 4) {
      c *= 1.0 + t * 0.3; let smear = skin(q / 1.3 + go, 6).b - 0.5; dent += rel * select(0.35, 0.05, kind == 9); rough = select(t * 0.2 + smear * 0.16, wear * (0.12 + smear * 0.3), kind == 9); if (plane) { c = mix(c, 0.2 + c * 0.8, wear * 0.5 * exp(-e / 0.004) * smoothstep(-0.1, 0.2, t)); }
    } else {
      dent += rel * 0.55; c *= 1.0 + t * 0.35; let stain = skin(q / 1.7 + go, 0).b; c = mix(c, c * vec3f(0.66, 0.54, 0.38), wear * (0.8 * smoothstep(0.45, 0.25, stain) + 0.5 * smoothstep(0.05, 0.0, abs(stain - 0.47)) + select(0.0, 0.5 * exp(-e / 0.012), plane)));
      if (kind == 8 && plane && min(dim.x, dim.y) > 0.05 && an.y + an.z > 0.5) { // typed lines: a heading, paragraphs of words, and where they are too small to see, their grey
        let up = dim.y > dim.x; let p = select(q.yx, q, up); let D = select(dim.yx, dim, up); let y = p.y / 0.0085; let n = floor(y); let rows = D.y / 0.0085; let gone = step(0.86, chance(vec2f(floor(n / 5.0), seed))) + step(0.9, chance(vec2f(n, seed + 3.0))); let end = D.x - 0.022 - select(D.x * 0.06 * chance(vec2f(n, 2.0)), D.x * 0.4 * chance(vec2f(n, seed)), wrap(n, 5.0) > 3.5);
        let word = step(0.17, chance(vec2f(floor(p.x / 0.0052 + chance(vec2f(n, 5.0)) * 3.0), n + seed * 91.0))); let line = smoothstep(0.22, 0.3, fract(y)) * smoothstep(0.78, 0.7, fract(y)); let ink = mix(0.28, line * word * mix(0.75, 1.0, chance(floor(p / 0.0013))), clamp(0.0019 / px1, 0.0, 1.0)) * step(0.022, p.x) * step(p.x, end) * step(3.0, n) * step(n, rows - 4.0) * (1.0 - min(gone, 1.0));
        c = mix(c, vec3f(0.03, 0.03, 0.04), ink * 0.8); }
    }
    if (!plane) { dent *= clamp(0.0022 / px1, 0.0, 1.0) * clamp(1.4 - length(fwidth(v.n)) * 9.0, 0.0, 1.0); }
  }
  s.albedo = c; s.glow += c * v.mat.z * 2.2; s.metal *= clamp(wrap(v.mat.y + 0.001, 2.0), 0.0, 1.0) * (1.0 - rusty); if (dot(dent, dent) > 1e-6) { s.normal = dented(flat, ax, ay, dpdx(q), dpdy(q) * $UP, vec3f(-dent, 1)); }
  s.rough = clamp(s.rough + rough, 0.08, 1.0); s.rough = max(s.rough, min(0.86, smoothstep(0.0004, 0.0055, max(length(dpdx(v.p)), length(dpdy(v.p)))) * 0.8 + length(fwidth(v.n)) * 1.2)) * clamp(v.mat.x, 0.08, 1.0); // a glint smaller than a pixel would burn like a lamp`
let mat: MeshStandardMaterial | undefined
/** What furniture is made of: colour, roughness, metal and glow are painted into the mesh like into every sculpted model, with the scans over it where the build has them. */
export function fitMaterial(g: Game): MeshStandardMaterial {
  cut(g); if (mat) return mat; mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); mat.name = 'furniture'
  return hook(mat, {
    name: 'furniture', uniforms: FIT, attrs: 'gMat: vec3f,\ngFit: vec4f,', vary: 'mat: vec3f,\nfit: vec4f,\np: vec3f,\nn: vec3f,\nmark: f32,', defs: DEFS, surface: SKIN,
    vertex: 'v.mat = in.gMat; v.fit = in.gFit; v.p = p; v.n = n; v.mark = dot(vec3f(o.a.w, o.b.w, o.c.w), vec3f(0.37, 0.11, 0.73));', before: 'if (!(dot(flat, flat) > 0.5)) { flat = -g.look; spot.flat = flat; s.normal = flat; }',
  })
}
