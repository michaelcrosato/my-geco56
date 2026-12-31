// Things light and darken each other. Once the solid scene is drawn, every second pixel of every second row looks around itself in the depth of the picture, along a line through itself:
//  - what stands close by keeps light from all around away: the darkness of corners and under feet;
//  - whatever it meets within some metres sends it the light that it shows itself: a red carpet warms the wall, lava and signs shine on what is near, a white figure gets green feet on a meadow.
//    What the sky, or the soft light of a room, was thought to send from there is taken off for it, so that nothing gets brighter just because it is surrounded.
// Neighbours look along other lines and share what they find, and so do pictures. The next picture is lit with it: shade() asks nearAt(), so a surface's own colour, metal and dents all count.
// How strong it is was measured against a room of one red and one green wall worked out ray by ray: about four fifths of what light would do that has bounced many times off all that is in the picture.
// What lies outside the picture or is hidden in it gives nothing.
import { clamp } from '../core/math'
import type { Shared } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import { part, type Flags } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import type { Pipeline } from './pipeline'
import { squares, type Seen } from './seen'

part('small', /* wgsl */`
#include eyespace
/// Places of the pixels of what is half as wide and high, as the eye sees them. Call small() first.
var<private> smallFrom: vec2f; var<private> smallPer: vec2f;
fn small() { let k = vec2f(g.proj[0][0], g.proj[1][1]); smallFrom = (vec2f(3.0 * g.texel.x - 1.0, 1.0 - 3.0 * g.texel.y) + vec2f(g.proj[2][0], g.proj[2][1])) / k; smallPer = vec2f(4.0, -4.0) * g.texel / k; }
fn smallAt(i: vec2i, z: f32) -> vec3f { return vec3f((smallFrom + smallPer * vec2f(i)) * z, -z); }
/// How many pictures there were before this one in a row, and which round of gathering within this picture it is.
fn picturesSo() -> i32 { return i32(g.frame) % 1024; }
fn roundNow() -> i32 { return i32(g.frame) / 1024; }
`)

const GATHER = /* wgsl */`#include small, air, open, ambient, before
#if LEVEL
#include shade
#endif
/// Two numbers for every pixel that differ as much as they can from those of its neighbours, and of the pictures before: its place on a curve that fills the plane, counted on in steps that never meet again.
fn unlike(p: vec2u, turn: u32) -> vec2f {
  var q = p & vec2u(63); var d = 0u; for (var s = 32u; s > 0u; s >>= 1u) { let r = min(q & vec2u(s), vec2u(1)); d += s * s * ((3u * r.x) ^ r.y); if (r.y == 0u) { if (r.x == 1u) { q = 63u - q; } q = q.yx; } } return fract(0.5 + f32(d + 288u * (turn & 63u)) * vec2f(0.7548776662, 0.5698402910));
}
/// One half of a slice through the eye and the surface. Angles count from the eye's own direction outwards and are given by their cosines.
struct Half { up: f32 /* how far the surface leans to this side, as a sine */, on: f32 /* and towards the eye, as a cosine */, rim: f32 /* cosine of the angle where the surface itself begins */, all: f32 /* light from all around that falls in here */ }
/// The part of that light that comes from between the eye and an angle.
fn upTo(h: Half, c: f32) -> f32 { let x = abs(c); let r = sqrt(max(1.0 - x, 0.0)); let s = r * (1.0 + (0.4587 - 0.0445 * x) * x); let a = r * (1.5707963 - 0.156583 * x); return select(0.5 * (h.on * s * s + h.up * (select(PI - a, a, c >= 0.0) - c * s)), h.all, c <= h.rim); }
/// What the pixel at p, which faces n, finds along one line: light that comes from there less what was thought to come (rgb), and how much of the light from all around still gets here (a).
fn look(i: vec2i, size: vec2i, p: vec3f, n: vec3f) -> vec4f {
  let z = -p.z; let perMetre = 0.25 * g.proj[1][1] * g.size.y / z; let close = m.close * (1.0 + min(2.0, z * 0.02)); let near = min(close * perMetre, 90.0); if (near < 1.5) { return vec4f(0, 0, 0, 1); }
  let v = normalize(-p); let turn = u32(picturesSo() + roundNow()); let luck = unlike(vec2u(i), turn); let chance = dots(vec2f(i) + f32(turn & 63u) * 5.588);
#if LIGHT
  let most = max(near, min(m.reach * perMetre, 1.2 * f32(size.y))); var light = vec3f(0); var shut = 0.0; var toward = vec3f(0);
#else
  let most = near;
#endif
  let least = min(1.3, near); var open = 0.0; var whole = 0.0; let nv = saturate(dot(n, v)); let tilt = n - v * dot(n, v); let steep = normalize(vec2f(tilt.x, -tilt.y) + vec2f(1e-5, 0));
  for (var s = 0; s < $WAYS; s++) {
    // a surface seen from its side gets most of its light along the way it is tilted: there it looks more often, as often as light comes from there
    let u = fract(luck.x + f32(s) / $WAYS.0); var phi = PI * u / max(nv, 1e-4); if (u > nv) { phi = asin(clamp(2.0 * (u - nv) / max(1.0 - nv, 1e-4) - 1.0, -1.0, 1.0)); } let turned = vec2f(cos(phi), sin(phi)); let dir = vec2f(steep.x * turned.x - steep.y * turned.y, steep.x * turned.y + steep.y * turned.x); let dv = vec3f(dir.x, -dir.y, 0); let ortho = dv - dot(dv, v) * v; let axis = normalize(cross(dv, v)); let pn = n - axis * dot(n, axis); let pl = length(pn);
    let on = clamp(dot(pn, v) / max(pl, 1e-4), -1.0, 1.0); let lean = select(-1.0, 1.0, dot(ortho, pn) >= 0.0) * sqrt(1.0 - on * on); let angle = select(-1.0, 1.0, lean >= 0.0) * acos(on);
    for (var side = 0; side < 2; side++) {
      let way = select(1.0, -1.0, side == 1); let go = dir * way; let h = Half(lean * way, on, -lean * way, 0.5 * (on + lean * way * (PI * 0.5 + way * angle))); whole += pl * h.all;
      let out = select((vec2f(size) - 1.0 - vec2f(i)) / max(go, vec2f(1e-6)), vec2f(i) / max(-go, vec2f(1e-6)), go < vec2f(0)); let far = min(most, min(out.x, out.y)); var rise = -1.0; var was = h.rim; var zWas = z; var dWas = 0.0; var taken = 0u; let wide = max(far / near, 1.0); let last = select($CLOSE - 1, $CLOSE + $WIDE - 1, wide > 1.1);
      for (var k = select(0, last + 1, far < least || h.all < 1e-3); k <= last; k++) { // five looks where things touch, and three farther and farther away
        let t = f32(k) + luck.y; let d = select(near * pow(wide, (t - $CLOSE.0) / $WIDE.0), mix(least, min(near, far), t * t / ($CLOSE.0 * $CLOSE.0)), k < $CLOSE); let q = i + vec2i(round(go * d)); let hit = textureLoad(depth, q, 0).rg; let zq = hit.r; let to = smallAt(q, zq) - p; let len = max(length(to), 1e-5); let tv = dot(to, v); let c = tv / len; let hole = hit.g < -1.5; if (!hole) { rise = max(rise, mix(-1.0, c, clamp((close - len) / (close * 0.6), 0.0, 1.0))); } // nothing is dark because there is a door or a mirror beside it
#if LIGHT
        // a thing covers the angles from where it is seen to a little behind that; a wall or a floor, where this look and the last one met the same surface, all in between
        let thick = m.thick + 0.2 * len; var front = c; var back = (tv - thick) * inverseSqrt(max(len * len - 2.0 * thick * tv + thick * thick, 1e-9)); if (abs(zq - zWas) < (d - dWas) / perMetre * 5.0 + 0.04) { back = min(back, was); } was = front; zWas = zq; dWas = d;
        if (k == last) { let e = i + vec2i(round(go * far)); let ze = textureLoad(depth, e, 0).r; let end = smallAt(e, ze) - p; if (abs(ze - zq) < (far - d) / perMetre * 5.0 + 0.04) { front = max(front, dot(end, v) / max(length(end), 1e-5)); } } // the last one speaks for the rest of the way
        let fades = saturate((1.0 - len / m.reach) * 3.0); if (fades <= 0.0 || hit.g == -1.0) { continue; }
        let lo = u32(upTo(h, front) / h.all * 32.0 + chance); let hi = min(u32(upTo(h, back) / h.all * 32.0 + chance), 32u); var bits = 0u; if (hi > lo) { bits = (0xffffffffu >> (32u - (hi - lo))) << lo; } let more = bits & ~taken; taken |= bits;
        if (more == 0u) { continue; }
        // the farther away, the larger the square it takes the colour from: a few looks have to do for all there is
        var color: vec3f; if (d > 8.0) { let all = vec2f(textureDimensions(picture)); let level = 2.0 + log2(clamp(d * 0.0375, 1.0, 8.0)); let c = textureSampleLevel(picture, pictureS, vec2f(f32(q.x) + 0.5, min(f32(q.y) + 0.5, all.y * 0.5 - 16.0)) / all, level); color = c.rgb / max(c.a, 0.02); } else { color = textureLoad(picture, q, 0).rgb; } color *= min(1.0, m.top / max(max3(color), 1e-3));
        let edge = vec2f(min(q, size - 1 - q)); let w = f32(countOneBits(more)) / 32.0 * pl * h.all * fades * saturate(min(edge.x, edge.y) / (0.02 * f32(size.y)));
        light += color * w * mix(0.25, 1.0, smoothstep(-0.05, 0.3, -dot(facing(select(hit.g, -2.0 - hit.g, hole)), to) / len)); shut += w; toward += to * (w / len); // a thing whose lit side one cannot see from here: some light, by its colour
#endif
      }
      open += pl * upTo(h, clamp(rise, -1.0, 1.0));
    }
  }
  whole = max(whole, 1e-4); open = clamp(open / whole, 0.0, 1.0); let left = pow(open, m.dark); var net = vec3f(0);
#if LIGHT
  shut /= whole; toward = (g.toWorld * vec4f(toward / whole, 0)).xyz; let much = min(m.power, 0.9 / max(shut, 1e-3)); light *= much / whole; // never more than nine tenths of it go on, or white rooms would glow up by themselves
  let at = (g.toWorld * vec4f(p, 1)).xyz; let haze = airAt(at, g.eye); light = max(light - haze.rgb * (haze.a * shut * much), vec3f(0)) / max(1.0 - haze.a, 0.3); // what the air has laid over it does not come from there
  // the light that was thought to come from where these things stand, by the picture of the sky or by the soft light of a room
  let wn = (g.toWorld * vec4f(n, 0)).xyz; var thought = vec3f(0); var own = vec3f(0); var sky = 1.0;
#if LEVEL
  let room = lvFrom(at, wn, toward / max(length(toward), 1e-4)); sky = 1.0 - room.a; thought = room.rgb * shut * 0.8; own = lvFrom(at, wn, wn).rgb; // the soft light of a room was worked out ray by ray: no more of it is taken off than is found here in its place, or rooms would get darker
#endif
  if (sky > 0.0) { let top = ambient(vec3f(0, 1, 0)); let bottom = ambient(vec3f(0, -1, 0)); let see = skyAt(at, wn) * sky; thought += (0.5 * (top + bottom) * shut + 0.75 * (top - bottom) * toward.y) * see; own += ambient(wn) * see; }
  net = light - max(thought - own * (1.0 - left), vec3f(0)) * min(much, 1.0);
#endif
  return vec4f(net - max(lum(net), 0.0) * (1.0 - left), open); // where things touch it stays as dark as it is, and only takes on colour
}
#if LIGHT
var<workgroup> tell: array<vec3f, 64>;
#endif
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) tile: vec3u) {
  let size = vec2i(textureDimensions(depth)); let i = vec2i(id.xy); var told = vec3f(0); small();
  if (all(i < size)) {
    let here = textureLoad(depth, i, 0).rg; var f = vec4f(0, 0, 0, 1);
    if (here.g >= 0.0) {
      let p = smallAt(i, here.r); let n = facing(here.g); f = sound(look(i, size, p, n));
#if LIGHT
      let nv = max(dot(n, normalize(-p)), 0.05); var fits = 0.0; let was = nearFound((g.toWorld * vec4f(p, 1)).xyz, 2.0 * smallPer.x * here.r * sqrt(1.0 - nv * nv) / nv, &fits); if (fits > 0.5) { let d = lum(f.rgb - was.rgb); told = vec3f(d, d * d, 1); }
#endif
    }
    textureStore(raw, i, f);
  }
#if LIGHT
  // is there other light here than in the last picture? One pixel cannot know, with so few looks; the 64 of a square can: by how much it is more or less, and how far they are apart by chance
  tell[one] = told; workgroupBarrier(); if (one == 0u) { var sum = vec3f(0); for (var k = 0u; k < 64u; k++) { sum += tell[k]; } sum /= max(sum.z, 1.0); textureStore(news, tile.xy, vec4f(sum.x, sqrt(max(sum.y - sum.x * sum.x, 0.0)), 0, 0)); }
#endif
}`

/** Neighbours that lie on the same surface share what they found: light with 36 of them, darkness, which is finer, with 16. Then the last picture's result counts as much as it still fits. */
const SETTLE = /* wgsl */`#include small, before
var<workgroup> found: array<vec4f, 196>; var<workgroup> lies: array<f32, 196>;
@compute @workgroup_size(8, 8) fn settle(@builtin(workgroup_id) tile: vec3u, @builtin(local_invocation_index) one: u32, @builtin(local_invocation_id) l: vec3u, @builtin(global_invocation_id) id: vec3u) {
  let size = vec2i(textureDimensions(depth)); let first = vec2i(tile.xy) * 8 - 3; for (var j = one; j < 196u; j += 64u) { let q = clamp(first + vec2i(i32(j % 14u), i32(j / 14u)), vec2i(0), size - 1); found[j] = textureLoad(raw, q, 0); lies[j] = textureLoad(depth, q, 0).r; }
  workgroupBarrier();
  let i = vec2i(id.xy); if (any(i >= size)) { return; } let to = i + vec2i(0, i32(textureDimensions(picture).y) / 2); let c = i32(l.y + 3u) * 14 + i32(l.x + 3u); let z = lies[c]; if (isSky(z)) { textureStore(picture, to, vec4f(0, 0, 0, 1)); return; }
  let dx = vec2f(z - lies[c - 1], lies[c + 1] - z); let dy = vec2f(z - lies[c - 14], lies[c + 14] - z); let slope = vec2f(select(dx.y, dx.x, abs(dx.x) < abs(dx.y)), select(dy.y, dy.x, abs(dy.x) < abs(dy.y)));
  var sum = vec4f(0); var sq = vec4f(0); var w = vec4f(0); let strict = 1.0 / (0.012 * z + 0.01);
  for (var y = -3; y <= 3; y++) { for (var x = -3; x <= 3; x++) { // half of the outermost ones, so that every place of the pattern counts the same
    let j = c + y * 14 + x; let e = vec2f(f32(abs(x)), f32(abs(y))); let near = saturate(vec2f(2.5) - e); let k = exp(-abs(lies[j] - z - dot(slope, vec2f(f32(x), f32(y)))) * strict) * vec4f(vec3f(select(1.0, 0.5, e.x > 2.5) * select(1.0, 0.5, e.y > 2.5)), near.x * near.y);
    let f = found[j]; sum += f * k; sq += f * f * k; w += k;
  } }
  // a small bright thing is met by few looks, and now and then by none of these 36: how much chance there is in it, and whether it has changed, is seen from more of them
  let now = sum / w; var differ = sqrt(max(sq / w - now * now, vec4f(0))); differ.a = max(differ.a, 0.3 * saturate(1.125 - w.a * 0.125)); // a leaf with no neighbours of its own does not know either
#if LIGHT
  let told = textureSampleLevel(news, newsS, (vec2f(i) + 0.5) / (8.0 * vec2f(textureDimensions(news))), 0).rg; differ = max(differ, vec4f(vec3f(told.y), 0));
#endif
  let slack = abs(now) * 0.02 + 1e-4; var fits = 0.0; small(); let loose = 2.0 * (abs(slope.x) + abs(slope.y)); var was = nearFound((g.toWorld * vec4f(smallAt(i, z), 1)).xyz, loose, &fits);
#if LIGHT
  { // the light of the last picture comes from four neighbours as well: so it goes on spreading over a surface until it is smooth, while darkness stays where it is
    var sum4 = vec4f(was.rgb, 1) * fits; for (var k = 0; k < 4; k++) {
      let e = select(vec2i(2, 1), vec2i(-1, 2), (k & 1) == 1) * select(1, -1, k > 1); let zn = lies[c + e.y * 14 + e.x]; if (abs(zn - z - dot(slope, vec2f(e))) * strict > 0.7) { continue; }
      var f = 0.0; let l4 = nearFound((g.toWorld * vec4f(smallAt(i + e, zn), 1)).xyz, loose, &f); sum4 += vec4f(l4.rgb, 1) * f;
    } was = vec4f(sum4.rgb / max(sum4.a, 1e-3), was.a);
  }
#endif
  let round = roundNow(); var share = m.share * vec4f(1, 1, 1, 2); share = mix(share, max(share, vec4f(0.5, 0.5, 0.5, 0.9)), smoothstep(vec4f(1.5), vec4f(4), abs(now - was) / (differ * max(vec4f(0.3), 1.2 / sqrt(w)) + slack))); // chance alone moves a mean but little: more than that, and something has moved
#if LIGHT
  share = max(share, vec4f(vec3f(0.5 * smoothstep(1.5, 4.0, abs(told.x) / (told.y * 0.125 + 0.03 * abs(lum(was.rgb)) + 1e-4))), 0));
#endif
  if (round > 0) { share = vec4f(1.0 / f32(round + 1)); }
  textureStore(picture, to, mix(now, clamp(was, now - differ * 1.25 - slack, now + differ * 1.25 + slack), fits * (1.0 - share)));
}`

/** Rounds of looking around in a picture that stands alone: an odd number, so that the last one lands where the next picture looks. */
const ROUNDS = 5
/** What every pixel finds by itself, and what each square of 8 by 8 of them has to tell. */
export interface Finds { around: Sheet; news: Sheet }
export class Bounce {
  private readonly made = new Map<string, Work>(); private readonly u = { depth: { value: null as any }, picture: { value: null as any }, close: { value: 1 }, reach: { value: 6 }, dark: { value: 1.4 }, power: { value: 1 }, thick: { value: 0.3 }, top: { value: 12 } }
  private readonly s = { depth: { value: null as any }, raw: { value: null as any }, news: { value: null as any }, share: { value: 0.1 } }
  constructor(readonly p: Pipeline) {}
  private good?: Work
  private work(name: string, make: () => Work) { let w = this.made.get(name); if (!w) this.made.set(name, w = make()); return w }
  /** @internal Has its shaders translated, before they are needed. */
  ask(seen: Seen, on: Finds): [Work, Work] {
    const { u, s, p } = this, { gpu, quality: Q, post: P } = p, first = seen.picture(true), light = Q.bounce && P.bounce > 0, flags: Flags = { WAYS: Q.taps > 16 ? 2 : 1, CLOSE: 5, WIDE: 3, LIGHT: light, LEVEL: !!gpu.common }; u.depth.value = s.depth.value = seen.depth; u.picture.value = first; s.raw.value = on.around; s.news.value = on.news
    const gather = this.work(Object.values(flags).join(), () => new Work(gpu, { name: 'near things', code: GATHER, common: !!gpu.common, uniforms: u, onto: { raw: { sheet: on.around }, ...(light ? { news: { sheet: on.news } } : {}) }, flags })), settle = this.work(`settled ${light}`, () => new Work(gpu, { name: 'near things, settled', code: SETTLE, uniforms: s, onto: { picture: { sheet: first } }, flags: { LIGHT: light } }))
    if (gather.ready) this.good = gather; const { good } = this; return [good && (!good.o.common || gpu.common) ? good : gather, settle] // while another kind of it is being translated the last one goes on, but not one for rooms where there are none any more
  }
  /** Looks around in what the keeper has just taken. alone: there is no last picture, so all is gathered now. False while the shaders are not there yet. */
  run(seen: Seen, on: Finds, maps: Shared, alone: boolean) {
    const [gather, settle] = this.ask(seen, on); if (!gather.ready || !settle.ready) return false
    const { p, u, s } = this, { post: P, eyes: E } = p, size = Math.max(0.12, p.size), first = seen.picture(true), other = seen.picture(), n = squares(...seen.small)
    u.close.value = P.aoRadius * size; u.reach.value = 6 * size; u.dark.value = p.contact; u.power.value = 1.25 * clamp(P.bounce, 0, 1.5); u.thick.value = 0.25 * size; s.share.value = Math.max(1 / Math.min(32, 10 + seen.still), 1 / (seen.row + ROUNDS)); gather.onto.raw.sheet = on.around; if (gather.onto.news) gather.onto.news.sheet = on.news
    for (let r = 0; r < (alone ? ROUNDS : 1); r++) {
      const [to, was] = r % 2 ? [other, first] : [first, other]; if (r) E.seen.value = p.contact; p.with({ ...maps, sceneColor: was.card.view }); p.work(gather, n, r); settle.onto.picture.sheet = to; p.work(settle, n, r)
    } return true
  }
}
