// The one shader behind all of three.js's own materials (MeshStandardMaterial, MeshLambertMaterial, MeshBasicMaterial …). Whatever a material does not use is not in it.
// Hooks put their lines where the //! marks stand; see Hook in shader.ts for the names they may use there.
import { part } from './wgsl'

part('corner', /* wgsl */`
#include globals, object
/// The rows of the matrix that bends a corner with its bones, straight to the world.
struct Bent { a: vec4f, b: vec4f, c: vec4f }
#if SKIN
fn bent(first: f32, which: vec4u, weight: vec4f) -> Bent { var r = Bent(vec4f(0), vec4f(0), vec4f(0)); for (var i = 0; i < 4; i++) { let t = weight[i]; if (t > 0.0) { let k = u32(first) + which[i] * 3u; r.a += bone(k) * t; r.b += bone(k + 1u) * t; r.c += bone(k + 2u) * t; } } return r; }
#endif
`)

part('nearer', /* wgsl */`
#include globals
/// A corner at the same place in the picture, but as far away as if it were so many metres nearer to the eye, or farther from it below 0.
fn nearer(clip: vec4f, at: vec3f, by: f32) -> vec4f { let far = distance(g.eye, at); let to = select(-g.look, (g.eye - at) / max(far, 1e-4), g.persp > 0.5) * min(by, far * 0.5); let c = g.viewProj * vec4f(at + to, 1); return vec4f(clip.xy, c.z / max(c.w, 1e-4) * clip.w, clip.w); }
`)

/** Where the corners lie and nothing else: the shadow of whatever does not move them itself and has no holes, however it looks. All such things share these few shaders, and the card has next to nothing to do for a corner. */
export const DARK = /* wgsl */`
#include corner
#if WIND
#include wind
#endif
struct In {
  position: vec3f,
#if SKIN
  skinIndex: vec4u,
  skinWeight: vec4f,
#endif
#if COPIES
  im0: vec4f,
  im1: vec4f,
  im2: vec4f,
  im3: vec4f,
#endif
#if COPIES || LISTED
  slot: u32,
#endif
#if WIND
  gSway: f32,
#endif
}
@vertex fn corner(in: In, @builtin(instance_index) copy: u32) -> @builtin(position) vec4f {
#if COPIES || LISTED
  let o = thing(in.slot);
#else
  let o = thing(copy);
#endif
  var p = in.position;
#if COPIES
  p = in.im0.xyz * p.x + in.im1.xyz * p.y + in.im2.xyz * p.z + in.im3.xyz;
#endif
#if SKIN
  let B = bent(o.more.y, in.skinIndex, in.skinWeight); let q = vec4f(p, 1); var w = vec3f(dot(B.a, q), dot(B.b, q), dot(B.c, q));
#else
  var w = place(o, p);
#endif
#if WIND
  w += windAt(w, in.gSway, in.position.y) * $WIND;
#if BEND
  w += pushAt(w, in.gSway);
#endif
#endif
  return g.viewProj * vec4f(w, 1);
}
`

export const SURFACE = /* wgsl */`
diagnostic(off, derivative_uniformity);
#include globals, object, corner, maths, bump, shade, paint, cover, wind
#if VEIL
#include veiled
#endif
#if PRINTS
#include printed
#endif
//!material
struct In {
  position: vec3f,
#if NORMAL
  normal: vec3f,
#endif
#if UV
  uv: vec2f,
#endif
#if COLOR
  color: $COLOR_TYPE,
#endif
#if SKIN
  skinIndex: vec4u,
  skinWeight: vec4f,
#endif
#if COPIES
  im0: vec4f,
  im1: vec4f,
  im2: vec4f,
  im3: vec4f,
#endif
#if COPY_COLOR
  instanceColor: vec3f,
#endif
#if COPIES || POINTS || MANY || LISTED
  slot: u32,
#endif
#if WIND
  gSway: f32,
#endif
#if FADE
  aFade: vec2f,
#endif
  //!attrs
}
struct Vary {
  at: vec3f,
  rel: vec3f, // the same counted from the eye: far from the middle of the world only this says how a place changes from one pixel to the next
  face: vec3f,
  uv: vec2f,
  color: vec4f,
#if FADE
  fade: f32,
#endif
  @flat id: u32,
  //!vary
}
//!defs

@vertex fn corner(in: In, @builtin(instance_index) copy: u32, @builtin(vertex_index) vertex: u32) -> Vary {
  var v: Vary;
#if COPIES || POINTS || MANY || LISTED
  let id = in.slot;
#else
  let id = copy;
#endif
  let o = thing(id); var p = in.position;
#if NORMAL
  var n = in.normal;
#else
  var n = vec3f(0, 1, 0);
#endif
#if UV
  var uv = in.uv;
#else
  var uv = vec2f(0);
#endif
  var c = o.color;
#if COLOR == 3
  c *= vec4f(in.color, 1);
#elif COLOR == 4
  c *= in.color;
#endif
#if COPY_COLOR
  c *= vec4f(in.instanceColor, 1);
#endif
  //!vertex
#if COPIES
  { let q = p; p = in.im0.xyz * q.x + in.im1.xyz * q.y + in.im2.xyz * q.z + in.im3.xyz; let cx = cross(in.im1.xyz, in.im2.xyz); n = (cx * n.x + cross(in.im2.xyz, in.im0.xyz) * n.y + cross(in.im0.xyz, in.im1.xyz) * n.z) * select(-1.0, 1.0, dot(cx, in.im0.xyz) >= 0.0); }
#endif
#if SKIN
  let B = bent(o.more.y, in.skinIndex, in.skinWeight); let q = vec4f(p, 1); var w = vec3f(dot(B.a, q), dot(B.b, q), dot(B.c, q)); var wn = vec3f(dot(B.a.xyz, n), dot(B.b.xyz, n), dot(B.c.xyz, n));
#elif SPRITE
  let middle = vec3f(o.a.w, o.b.w, o.c.w); let wide = vec2f(length(vec3f(o.a.x, o.b.x, o.c.x)), length(vec3f(o.a.y, o.b.y, o.c.y))) * select(dot(middle - g.eye, g.look), 1.0, m.shrink > 0.5 || g.persp < 0.5); let q = turn(m.spin) * ((p.xy + 0.5 - vec2f(o.a.z, o.b.z)) * wide); var w = middle + g.toWorld[0].xyz * q.x + g.toWorld[1].xyz * q.y; var wn = -g.look;
#else
  var w = place(o, p); var wn = face(o, n);
#endif
#if WIND
  w += windAt(w, in.gSway, in.position.y) * $WIND;
#if BEND
  w += pushAt(w, in.gSway);
#endif
#endif
  //!world
#if UVMAT
  uv = (m.uvMat * vec3f(uv, 1)).xy;
#endif
  v.at = w; v.rel = w - g.origin; v.face = wn; v.uv = uv; v.color = c; v.id = id; v.clip = g.viewProj * vec4f(w, 1);
#if FADE // the crown goes, the trunk stays: see veil.ts
  let leaf = $LEAF; v.fade = mix(1.0, in.aFade.x, select(smoothstep(-0.8, 0.5, w.y - in.aFade.y), 1.0, leaf)); if (leaf && v.fade < 0.004 && g.casting < 0.5 && g.hole.w <= 0.0) { v.clip = vec4f(2, 2, 2, 1); } // not where a trunk ends: what is left of it would be drawn out to the edge of the picture
#endif
#if POINTS // every point is a small square that faces the eye
  { let k = vec2f(f32(vertex & 1u), f32((vertex >> 1u) & 1u)); let wide = m.size * select(1.0, g.proj[1][1] * g.size.y * 0.5 / max(v.clip.w, 1e-4), m.shrink > 0.5 && g.persp > 0.5); v.clip += vec4f((k - 0.5) * wide * 2.0 * g.texel * v.clip.w, 0, 0); v.uv = vec2f(k.x, 1.0 - k.y); }
#if UVMAT
  v.uv = (m.uvMat * vec3f(v.uv, 1)).xy;
#endif
#endif
  //!clip
  return v;
}

#if SHADOW && (CUT || A2C || CUTS || GATES && HALF)
/// While shadows are drawn only holes matter, and where somebody is cut off.
@fragment fn paint(v: Vary, @builtin(front_facing) front: bool) {
#if GATES && HALF
  if (cutOff(moreOf(v.id).w, v.at) < 0.0) { discard; }
#endif
#if CUT || A2C || CUTS
  var uv = v.uv; let px = floor(v.clip.xy); let o = v.id; var s: Surface; s.alpha = v.color.a * m.opacity; s.albedo = vec3f(1); s.normal = v.face; s.ao = 1.0;
#if MAP
  s.alpha *= textureSample(map, mapS, uv).a;
#endif
#if ALPHAMAP
  s.alpha *= textureSample(alphaMap, alphaMapS, $UV_ALPHA).g;
#endif
  //!holes
#if CUT
  if (s.alpha < m.cut) { discard; }
#elif A2C
  if (s.alpha < select(0.5, m.cut, m.cut > 0.0)) { discard; }
#endif
#endif
}
#endif

#if !SHADOW
#if A2C
struct Out { @location(0) color: vec4f, @builtin(sample_mask) mask: u32 }
#endif
@fragment fn paint(v: Vary, @builtin(front_facing) front: bool)
#if A2C
-> Out {
#else
-> @location(0) vec4f {
#endif
  var uv = v.uv; let px = floor(v.clip.xy); let apart = g.eye - v.at; var spot: Spot; spot.at = v.at; spot.clip = v.clip; spot.depth = dot(-apart, g.look); spot.view = select(-g.look, normalize(apart), g.persp > 0.5);
  let ax = dpdx(v.rel); let ay = dpdy(v.rel) * $UP; spot.slope = cross(ax, ay); spot.perPixel = length(abs(ax) + abs(ay));
#if FACETS || !NORMAL
  var flat = normalize(spot.slope); let side = 1.0;
#else
  var flat = normalize(v.face);
#if BOTH && !ONE_FACE
  let side = select(-1.0, 1.0, front); flat *= side;
#else
  let side = 1.0;
#endif
#endif
  spot.flat = flat; spot.shadeAt = v.at; spot.front = front;
  var s: Surface; s.albedo = m.color * v.color.rgb; s.alpha = m.opacity * v.color.a; s.normal = flat; s.rough = m.rough; s.metal = m.metal; s.glow = m.glow; s.ao = 1.0; s.coat = m.coat; s.coatRough = m.coatRough; s.env = m.envPower; s.sheen = m.sheen; s.matt = $MATT; s.through = vec3f(1.25, 1.2, 0.55);
  //!before
#if MAP && !OWN_MAP
  { let t = textureSample(map, mapS, uv); s.albedo *= t.rgb; s.alpha *= t.a; }
#endif
#if ALPHAMAP
  s.alpha *= textureSample(alphaMap, alphaMapS, $UV_ALPHA).g;
#endif
#if ORM && !OWN_ORM
  { let t = textureSample(ormMap, ormMapS, $UV_ROUGH).rgb; s.ao = mix(1.0, t.r, m.aoPower); s.rough *= t.g; s.metal *= t.b; }
#endif
#if AOMAP
  s.ao = mix(1.0, textureSample(aoMap, aoMapS, $UV_AO).r, m.aoPower);
#endif
#if ROUGHMAP
  s.rough *= textureSample(roughMap, roughMapS, $UV_ROUGH).g;
#endif
#if METALMAP
  s.metal *= textureSample(metalMap, metalMapS, $UV_METAL).b;
#endif
#if GLOWMAP
  s.glow *= textureSample(emissiveMap, emissiveMapS, $UV_GLOW).rgb;
#endif
#if NMAP && !OWN_NMAP
  { // the picture's own axes on the surface, from how it changes between neighbours
    let lies = $UV_BUMP; let e = textureSample(normalMap, normalMapS, lies).xyz * 2.0 - 1.0; var d = e;
#if NMAP == 2
    d.z = sqrt(max(0.0, 1.0 - dot(e.xy, e.xy)));
#endif
    s.normal = dented(flat, ax, ay, dpdx(lies), dpdy(lies) * $UP, vec3f(d.xy * m.bump * side, d.z));
  }
#endif
  //!surface
#if CUT
  if (s.alpha < m.cut) { discard; }
#endif
  var more = moreOf(v.id);
#if GATES
  if (cutOff(more.w, v.at) < 0.0) { discard; } let cutBy = i32(max(more.w, 0.0) * 0.5) - 1; more.w = more.w % 2.0;
#endif
#if PEOPLE || PARTLY
  if (more.w < 0.996 && more.w <= dots(px)) { discard; }
#endif
#if PEOPLE
  if (g.gap.w > 0.0) { let a = g.gap.xyz - g.eye; let b = v.at - g.eye; let l = length(a); let t = dot(b, a) / l; let d = length(b - a * t / l); let w = g.gap.w * (0.4 + 0.6 * t / l); if (t < l - 0.7 && smoothstep(0.72, 1.12, d / w) <= dots(px)) { discard; } }
  else if (g.gap.w < 0.0) { // one of our own size goes as a whole, but for a haze that tells where he is: nobody is left standing there from the hips down
    let at = whereIs(v.id); let a = g.gap.xz - g.eye.xz; let b = at.xz - g.eye.xz; let l = max(length(a), 1e-3); let t = dot(b, a) / l; let line = mix(g.eye.y, g.gap.y, saturate(t / l)) - at.y;
    let k = smoothstep(0.66, 0.42, abs(b.x * a.y - b.y * a.x) / l) * smoothstep(l - 0.3, l - 0.75, t) * step(-0.4, line) * step(line, 2.6) * saturate(-g.gap.w); if (1.0 - 0.7 * k <= dots(px)) { discard; }
  }
#endif
#if FADE
  if (v.fade < 0.996) {
    var left = v.fade; if (g.hole.w > 0.0) { let a = g.hole.xyz - g.eye; let l = max(length(a), 1e-3); let b = v.at - g.eye; let t = clamp(dot(b, a) / l, 0.0, l); left = mix(left, 1.0, smoothstep(0.72, 1.15, length(b - a * t / l) / g.hole.w)); }
#if A2C
    s.alpha *= left; if (s.alpha < 0.02) { discard; }
#else
    if (smoothstep(0.22, 0.78, left) <= dots(px)) { discard; } // no half tones here, so as few dots as possible
#endif
  }
#endif
  let tint = tintOf(v.id); let flash = flashOf(v.id);
#if LIT
  if (tint.a > 0.0) { s.albedo = mix(s.albedo, tinted(s.albedo, tint.rgb), tint.a); }
#if PEOPLE
  { // dark clothes would be black holes at night, and black specks on someone who is small in the picture
    let far = smoothstep(0.007, 0.024, spot.perPixel); let l = lum(s.albedo); let miss = max((1.0 - g.white) * 0.8, 0.7 * far) * max(0.0, 0.15 - l); s.albedo = (s.albedo + mix(vec3f(miss), s.albedo * miss / max(l, 0.03), 0.6)) * (1.0 + 0.15 * far);
  }
#endif
  //!worn
#if TIDE && !OWN_SHORE && !NO_COVER
  s = soaked(s, spot, $KEEP_WET);
#endif
#if COVER && !NO_COVER
  s = covered(s, spot, vec3f($KEEP_SNOW, $KEEP_WET, $KEEP_FLAT));
#endif
#if VEIL && (PEOPLE || OWN_VEIL)
  veilShade(spot.at);
#if OWN_VEIL // a petal that shines a little by day
  s.glow *= skyLeft;
#endif
#elif VEIL
  s = veiled(s, spot, v.id);
#endif
#if PRINTS && !PEOPLE && !OWN_VEIL && !THIN
  s = printed(s, spot);
#endif
  //!ready
  var color = shade(s, spot);
  //!lit
  { // a rim of light, and people keep a bright edge in the dark
    var edge = g.style.y; var light = g.rim;
#if PEOPLE
    edge = max(edge, 0.25) * g.style.w * (1.0 + 3.6 * (1.0 - g.white)); light = max(light, vec3f(0.07, 0.08, 0.1));
#endif
#if VEIL
    edge *= rimLeft;
#endif
    if (edge > 0.0) { let r = pow(1.0 - saturate(dot(spot.view, s.normal)), g.style.z) * (1.0 - 0.9 * smoothstep(0.7, 0.98, s.normal.y)); color += light * r * edge * (0.35 + 0.65 * saturate(dot(s.normal, g.toWorld[1].xyz) * 0.5 + 0.5)) * (s.albedo * 0.7 + 0.3) * parts.left; }
  }
  color += s.albedo * more.x;
#else
  var color = s.albedo + s.glow;
#if NEAR
  color *= dimmed(nearAt(v.at, 2.0 * fwidth(spot.depth)).a);
#endif
  //!lit
  color = mix(color, tinted(color, tint.rgb), tint.a);
#endif
  if (flash.a > 0.0) { // struck: bright, but still a body. What faces the eye and the rim are brightest, and light and shade stay
#if LIT
    let to = saturate(dot(s.normal, spot.view)); let l = lum(color); let form = (0.62 + 0.9 * to * to + 0.9 * pow4(1.0 - to)) * (0.9 + 0.7 * l / (l + 0.3 * g.white));
#else
    let form = 1.0; let l = lum(color);
#endif
    color = mix(color, flash.rgb * max(g.white * form, 1.8 * l), flash.a);
  }
#if GATES && LINED
  if (!front && cutBy >= 0) { color = g.cutEnd[cutBy].rgb; } // the inside of whoever stands in an opening is all one
#endif
#if !NO_AIR
#if ADD
  color *= airLeft(v.at);
#else
  color = through(color, v.at);
#endif
#endif
  //!end
#if OPAQUE
  let out = vec4f(color, 1);
#else
  let out = vec4f(color, s.alpha);
#endif
#if A2C
  // So many of the four samples of a pixel as the surface covers, others from pixel to pixel; and others for every way a surface faces: leaves that lie one behind the other fill each other's gaps, where the
  // sky would shine through a whole crown if they all left the same samples open. Hardly anything counts as nothing and nearly all as all, so that a crown has no fringe of single dots.
  let way = vec3i(round(spot.slope / max(length(spot.slope), 1e-20) * 3.0)) + 3; let own = u32(way.x * 5 + way.y * 11 + way.z * 23) + v.id * 7u;
  let n = u32(clamp(s.alpha * 1.25 - 0.125, 0.0, 1.0) * 4.0 + 0.999 * dots(px + vec2f(vec2u(own * 13u, own * 29u) & vec2u(255u)))); if (n == 0u) { discard; } let turnBy = (u32(px.x + 2.0 * px.y) + own) & 3u; let full = (1u << min(n, 4u)) - 1u; return Out(out, ((full << turnBy) | (full >> (4u - turnBy))) & 15u);
#else
  return out;
#endif
}
#endif
`

part('dress', '#include object')

/** Age: bleached and flaking paint, streaks, dirt at its foot, moss on top and rust on metal. A hook at //!worn. */
export const WEAR = /* wgsl */`
fn stain(q: vec2f) -> vec2f { return (textureSample(wearNoise, wearNoiseS, q).rg - 0.5) * 1.8 + 0.5; }
fn worn(surface: Surface, at: vec3f, up: f32) -> Surface {
  var s = surface; let w = m.wear.x; if (w <= 0.0) { return s; }
  let wall = smoothstep(0.75, 0.3, abs(up)); let across = at.x + at.z; let q = select(vec2f(across, at.y), at.xz, abs(up) > 0.6) * m.wear.z + m.wear.w;
  let a = stain(q * 0.09); let b = stain(q * 0.41 + 0.3); let c = stain(q * 1.3 + 0.7); let n = a.x * 0.6 + b.y * 0.4; let foot = smoothstep(1.0, 0.0, at.y / m.wear.y + (n - 0.5) * 1.6); let run = stain(vec2f(across * 0.5, at.y * 0.035) * m.wear.z + 0.6).x * 0.65 + stain(vec2f(across * 1.7, at.y * 0.06) * m.wear.z).x * 0.35;
  var raw = s.albedo; let l = lum(raw); raw = mix(raw, mix(vec3f(l), raw, 0.4) * 0.8 + vec3f(0.036, 0.032, 0.025), w * (0.55 + 0.45 * smoothstep(0.38, 0.62, n)));
  let bare = smoothstep(0.0, 0.05, b.x * 0.5 + c.y * 0.3 + a.y * 0.2 - 0.79 + w * 0.22) * smoothstep(0.25, 0.6, w); raw = mix(raw, mix(vec3f(0.2, 0.15, 0.11), vec3f(0.34, 0.29, 0.23), c.x) * mix(0.75, 1.15, l), 0.7 * bare);
  raw *= 1.0 - w * (0.5 * wall * smoothstep(0.48, 0.66, run) + 0.16 * smoothstep(0.55, 0.35, n)); raw = mix(raw, vec3f(0.085, 0.066, 0.045), w * foot * 0.6 * wall);
  let moss = smoothstep(0.0, 0.2, n * 0.7 + c.x * 0.3 + max(up, 0.0) * 0.17 + foot * 0.1 - wall * 0.12 - 0.79 + w * 0.17) * smoothstep(0.15, 0.6, w); var rust = 0.0;
  if (s.matt < 0.5) { rust = s.metal * w * smoothstep(0.0, 0.14, n + foot * 0.1 - 0.72 + w * 0.3); raw = mix(raw, mix(vec3f(0.3, 0.11, 0.035), vec3f(0.12, 0.05, 0.025), b.x), rust); s.metal *= 1.0 - rust; s.rough = mix(s.rough, 0.96, max(w * 0.75, max(rust, moss))); }
  s.albedo = mix(raw, mix(vec3f(0.045, 0.058, 0.018), vec3f(0.19, 0.2, 0.062), c.y * 0.6 + b.x * 0.4), moss * 0.85 * (1.0 - rust)); return s;
}`
