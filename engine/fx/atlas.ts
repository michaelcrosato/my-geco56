// Pictures for particles, marks and ribbons, painted by the graphics card once at start-up, so a game ships none of them.
// Each is a layer of one sheet. Red, green: which way the surface faces, or how far along a stroke a point is.
// Blue: the hot middle, or the creases between the lobes of a cloud. Alpha: a smooth hill that is cut at any height, so shapes can wear away.
import { Vector2, type Texture } from 'three'
import type { Sheet } from '../gpu/pictures'
import type { Shader } from '../gpu/shader'
import { part } from '../gpu/wgsl'
import { effect } from '../render/passes'
import type { Pipeline } from '../render/pipeline'

interface Sprite {
  /** How many different drawings. */ n: number
  /** Body of a function in WGSL: p is -1..1 with y up, s is a different number for each drawing. Returns vec4f(x, y, mask, field). A number: the so many-th kind of hills, or with `solid` how fine the lumps of a cloud are. */ draw: string | number
  /** Where the edge sits in the field, and how wide it is. */ cut: number; soft: number
  /** Left, bottom, right and top of the part that is not empty, -1 to 1: only that is drawn. Default all of it. */ box?: [number, number, number, number]
  /** Takes light like a cloud or a drop. */ lit?: 1
  /** How much it adds to what is behind it instead of covering it. Pure light turns white by day; covering a little keeps its colour. */ add?: number
  /** Drawn with the slower shader. */ solid?: 1
  /** A little picture: solid colour with a darker rim. */ icon?: 1
  /** Stays soft under the cartoon looks. */ hazy?: 1
}

const sdf = (d: string) => `let d = ${d}; return vec4f(0, 0, clamp(-d * 7.0, 0.0, 1.0), edge(d));`
const table = {
  // clouds
  puff: { n: 4, cut: 0.02, soft: 0.75, lit: 1, solid: 1, box: [-0.84, -0.8, 0.84, 0.8], draw: 1 },
  ball: { n: 2, cut: 0.05, soft: 0.5, lit: 1, solid: 1, box: [-0.8, -0.72, 0.7, 0.72], draw: 0 },
  wisp: { n: 3, cut: 0.02, soft: 0.85, lit: 1, draw: 0 },
  splash: { n: 2, cut: 0.32, soft: 0.2, lit: 1, box: [-0.84, -0.95, 0.86, 0.86], draw: 1 },
  drop: { n: 1, cut: 0.4, soft: 0.2, lit: 1, box: [-0.62, -1, 0.62, 1], draw: `let q = p - vec2f(0, 0.36); let low = q.y < 0.0; let t = clamp((q.y + 1.3) / 1.3, 0.0, 1.0); let d = max(smin(length(q) - 0.5, select(9.0, abs(q.x) - 0.46 * t * t, low), 0.12), -p.y - 0.95);
    var n = vec2f(q.x / max(0.5 * select(1.0, t, low), 0.08), max(q.y, 0.0) * 2.0 - 0.15); n *= min(1.0, 0.95 / max(length(n), 1e-3)); return vec4f(n * 0.8, 0, clamp(0.45 - d * 2.6, 0.0, 1.0));` },
  // light
  glow: { n: 1, hazy: 1, add: 0.7, cut: 0, soft: 1, draw: 'let r = length(p); let k = max(1.0 - r, 0.0); return vec4f(p, exp(-r * r * 14.0), k * k * (0.35 + 0.65 * k));' },
  dot: { n: 1, add: 0.5, cut: 0.05, soft: 0.45, draw: 'let r = length(p); return vec4f(p, smoothstep(0.62, 0.15, r), max(1.0 - r, 0.0));' },
  spark: { n: 1, add: 0.5, cut: 0.02, soft: 0.6, box: [-0.7, -1, 0.7, 1], draw: 'let y = p.y * 0.5 + 0.5; let w = 0.9 * pow(y, 0.8) * sqrt(max(1.0 - pow(y, 7.0), 0.0)); let f = max(1.0 - abs(p.x) / max(w, 1e-3), 0.0) * smoothstep(0.0, 0.25, y); return vec4f(0, y, f * f * smoothstep(0.35, 0.9, y), f);' },
  glint: { n: 1, add: 0.65, cut: 0.0, soft: 0.5, draw: 'let q = abs(p); let f = max(max(1.0 - sqrt(q.x) - sqrt(q.y), 0.0) * 1.25, 0.6 * exp(-dot(p, p) * 16.0)); return vec4f(p, smoothstep(0.35, 0.75, f), min(f, 1.0));' },
  flare: { n: 2, add: 0.65, cut: 0.0, soft: 0.6, draw: `let r = length(p); let a = atan2(p.y, p.x); var f = 1.0 - r * 2.6;
    for (var i = 0.0; i < 11.0; i += 1.0) { let b = (i + 0.7 * h1(i + s * 9.0)) * 0.5712; let len = mix(0.42, 1.0, pow(h1(i * 3.0 + s * 5.0), 1.6)); let t = cos(a - b); let w = 0.085 * max(1.0 - r * t / len, 0.0); if (t > 0.0) { f = max(f, (1.0 - abs(sin(a - b)) * r / max(w, 1e-4)) * clamp(1.6 - 1.6 * r / len, 0.0, 1.0)); } }
    return vec4f(p, smoothstep(0.55, 0.0, r), clamp(f, 0.0, 1.0));` },
  rays: { n: 1, hazy: 1, add: 0.6, cut: 0, soft: 1, draw: 'let r = length(p); let a = clock(p); let f = smoothstep(0.35, 0.85, tn(vec2f(a * 24.0, 0.5), 24.0) * 0.6 + tn(vec2f(a * 57.0, 3.5), 57.0) * 0.4) * smoothstep(1.0, 0.15, r) * smoothstep(0.04, 0.3, r); return vec4f(p, f * f, f);' },
  pillar: { n: 1, hazy: 1, add: 0.55, cut: 0, soft: 0.9, draw: 'let x = abs(p.x); let y = p.y * 0.5 + 0.5; let f = max(1.0 - x, 0.0); return vec4f(0, y, smoothstep(0.4, 0.0, x) * smoothstep(1.0, 0.0, y), f * f * smoothstep(1.0, 0.25, y) * smoothstep(0.0, 0.04, y));' },
  // shapes of force
  burst: { n: 2, add: 0.15, cut: 0.3, soft: 0.12, draw: `let r = length(p); let x = clock(p) * (11.0 + s * 2.0); let R = mix(0.34, mix(0.62, 0.98, h1(floor(x) + s * 7.0)), pow(1.0 - abs(fract(x) - 0.5) * 2.0, 1.35));
    return vec4f(p, smoothstep(0.0, 0.3, 1.0 - r / (R * 0.72)), clamp(0.3 + (R - r) * 1.6, 0.0, 1.0) * step(r, 1.0));` },
  ring: { n: 1, add: 0.35, cut: 0.02, soft: 0.6, draw: 'let d = abs(length(p) - 0.86); return vec4f(atan2(p.y, p.x) / 3.14159, 0, smoothstep(0.05, 0.0, d), max(1.0 - d / 0.12, 0.0));' },
  wave: { n: 1, add: 0.35, cut: 0.02, soft: 0.8, draw: 'let r = length(p); let a = clock(p); let k = tn(vec2f(a * 40.0, r * 1.5), 40.0); let rim = smoothstep(0.97, 0.92, r); return vec4f(a * 2.0 - 1.0, 0, smoothstep(0.84, 0.91, r) * rim, rim * pow(smoothstep(0.25, 0.93, r), 2.4) * mix(1.0, 0.35 + 0.9 * k, smoothstep(0.95, 0.6, r)));' },
  slash: { n: 2, add: 0.4, cut: 0.03, soft: 0.45, box: [-1, 0.25, 1, 1], draw: `let q = p + vec2f(0, 0.42); let r = length(q) / 1.36; let a = atan2(q.x, q.y) / 1.02; let t = clamp(1.0 - a * a, 0.0, 1.0); let d = (0.985 - r) / mix(0.02, 0.30 + 0.06 * s, pow(t, 0.8)); let st = tn(vec2f(a * 2.2 + s, r * 26.0), 999.0);
    let f = smoothstep(-0.07, 0.06, d) * pow(clamp(1.0 - d, 0.0, 1.0), 1.15) * mix(1.0, 0.25 + 1.1 * st, smoothstep(0.1, 0.55, d)) * step(abs(a), 1.0) * smoothstep(0.0, 0.12, t); return vec4f(a, d, smoothstep(0.34, 0.06, d) * smoothstep(-0.05, 0.06, d), f);` },
  arc: { n: 2, add: 0.4, cut: 0.03, soft: 0.45, box: [-1, -0.6, 1, 1], draw: `let r = length(p); let a = atan2(p.x, p.y) / 2.2; let t = clamp(1.0 - a * a, 0.0, 1.0); let d = (0.97 - r) / mix(0.03, 0.42, pow(t, 0.7)); let st = tn(vec2f(a * 3.0 + s * 5.0, r * (17.0 + 9.0 * s)), 999.0);
    let f = smoothstep(-0.05, 0.04, d) * pow(clamp(1.0 - d, 0.0, 1.0), 1.2) * mix(1.0, 0.2 + 1.15 * st, smoothstep(0.06, 0.5, d)) * step(abs(a), 1.0) * smoothstep(0.0, 0.2, t); return vec4f(a, d, smoothstep(0.26, 0.04, d) * smoothstep(-0.04, 0.05, d) * smoothstep(0.0, 0.6, t), f);` },
  cut: { n: 1, add: 0.45, cut: 0.05, soft: 0.4, box: [-0.52, -1, 0.52, 1], draw: 'let t = clamp(1.0 - p.y * p.y, 0.0, 1.0); let f = max(1.0 - abs(p.x) / (0.5 * pow(t, 2.2) + 0.01), 0.0) * smoothstep(0.0, 0.1, t); return vec4f(p.y, p.x, smoothstep(0.35, 0.8, f), f);' },
  bolt: { n: 4, add: 0.55, cut: 0.0, soft: 0.8, draw: `let y = p.y; let k = 1.0 - y * y; let x = ((tn(vec2f(y * 2.3 + s * 5.0, s), 99.0) - 0.5) * 0.9 + (tn(vec2f(y * 6.0 + s * 3.0, s + 4.0), 99.0) - 0.5) * 0.42 + (tn(vec2f(y * 15.0, s + 9.0), 99.0) - 0.5) * 0.17) * min(1.0, k * 2.2);
    let y2 = (y + 0.35) * 1.2; let x2 = x + sign(h1(s + 3.0) - 0.5) * (y2 - 0.1) * 0.7 + (tn(vec2f(y * 9.0, s + 20.0), 99.0) - 0.5) * 0.3; let d = min(abs(p.x - x), select(9.0, abs(p.x - x2) + 0.02 + y2 * 0.04, y2 > 0.1 && y2 < 0.8));
    return vec4f(0, y, smoothstep(0.05, 0.01, d), max(clamp(1.0 - d / 0.05, 0.0, 1.0), 0.38 * exp(-d * 9.0)) * smoothstep(0.0, 0.12, k));` },
  swirl: { n: 1, add: 0.35, cut: 0.05, soft: 0.7, draw: 'let r = length(p); let w = atan2(p.y, p.x) * 3.0 + log(max(r, 0.02)) * 6.5; let f = (pow(0.5 + 0.5 * cos(w), 1.4) * 0.75 + 0.45 * tn(vec2f(w * 0.9549 * 0.5 + 40.0, r * 5.0), 3.0)) * smoothstep(1.0, 0.62, r) * smoothstep(0.02, 0.3, r); return vec4f(p, smoothstep(0.5, 0.95, f), clamp(f, 0.0, 1.0));' },
  flame: { n: 4, add: 0.35, cut: 0.03, soft: 0.6, box: [-0.58, -1, 0.58, 1], draw: `let y = clamp(p.y * 0.52 + 0.5, 0.0, 1.0); let x = p.x + (tn(vec2f(p.y * 1.6 + s * 7.0, s), 99.0) - 0.5) * 1.1 * y; let w = 0.66 * pow(1.0 - y, 0.72) * pow(smoothstep(0.0, 0.3, y), 0.5) + 1e-3;
    let n = fbm(vec2f(p.x * 2.6, p.y * 1.5 - s * 4.0) + s * 13.0); let f = clamp((1.0 - abs(x) / w) * 1.15 - (n - 0.28) * mix(0.25, 1.5, y), 0.0, 1.0); return vec4f(x / w, y, f * f * (1.15 - y), f);` },
  // little pictures
  bubble: { n: 1, add: 0.35, cut: 0.02, soft: 0.5, draw: 'let r = length(p) / 0.94; let f = select(max(1.0 - (r - 1.0) * 24.0, 0.0), 0.12 + 0.88 * pow(r, 5.0), r < 1.0); let shine = smoothstep(0.2, 0.06, length(p - vec2f(-0.36, 0.4))) + 0.7 * smoothstep(0.1, 0.02, length(p - vec2f(0.4, -0.45))); return vec4f(p / 0.94, shine, clamp(max(f, shine), 0.0, 1.0));' },
  flake: { n: 2, add: 0.2, cut: 0.34, soft: 0.2, draw: `let r = length(p); let a = wrap(atan2(p.y, p.x), 1.0471976) - 0.5235988; let q = r * vec2f(cos(a), abs(sin(a))); let e = vec2f(0.62, 0.785); var d = min(max(q.y - 0.05, q.x - 0.92), r - 0.13);
    for (var i = 0.0; i < 3.0; i += 1.0) { let u = q - vec2f(0.32 + i * 0.2 + s * 0.05, 0); d = min(d, length(u - e * clamp(dot(u, e), 0.0, (0.3 - i * 0.07) * mix(0.8, 1.2, h1(s + i)))) - 0.036); } return vec4f(p, clamp(-d * 12.0, 0.0, 1.0), edge(d));` },
  star: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let a = abs(wrap(atan2(p.x, p.y) + 0.6283185, 1.2566371) - 0.6283185); let q = length(p) * vec2f(sin(a), cos(a)); ' + sdf('dot(q - vec2f(0, 0.86), normalize(vec2f(0.5041, 0.2586))) - 0.06') },
  heart: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let q = vec2f(abs(p.x), p.y + 0.62) / 1.3; let u = q - vec2f(0, 1); let w = q - 0.5 * max(q.x + q.y, 0.0); let e = select(sqrt(min(dot(u, u), dot(w, w))) * sign(q.x - q.y), length(q - vec2f(0.25, 0.75)) - 0.3535534, q.x + q.y > 1.0); ' + sdf('e * 1.3 - 0.04') },
  plus: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let a = abs(p); let q = vec2f(max(a.x, a.y), min(a.x, a.y)); ' + sdf('length(max(q - vec2f(0.62, 0.17), vec2f(0))) - 0.1') },
  note: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let q = mat2x2f(0.94, 0.34, -0.34, 0.94) * (p - vec2f(-0.22, -0.56)); let d1 = (length(q / vec2f(0.34, 0.24)) - 1.0) * 0.25; let x = p.x - 0.08; let d2 = max(abs(x) - 0.075, max(-0.56 - p.y, p.y - 0.8)); let d3 = max(abs(p.y - (0.72 - x * 0.75 - x * x * 0.5)) - 0.17 * (1.0 - x * 0.7), max(-x, x - 0.6)); ' + sdf('min(d1, min(d2, d3)) - 0.02') },
  skull: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'var h = min(length(p - vec2f(0, 0.2)) - 0.62, length(max(abs(p - vec2f(0, -0.5)) - vec2f(0.27, 0.2), vec2f(0))) - 0.1); h = max(h, 0.18 - length((vec2f(abs(p.x), p.y) - vec2f(0.26, 0.1)) * vec2f(1, 0.9))); h = max(h, 0.07 - length((p - vec2f(0, -0.18)) * vec2f(1, 0.6))); h = max(h, 0.035 - abs(abs(p.x) - 0.12) - step(-0.42, p.y)); ' + sdf('h') },
  zed: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let a = abs(p); let d1 = max(abs(a.y - 0.5) - 0.1, a.x - 0.52); let d2 = max(max(abs(dot(p, normalize(vec2f(1, -0.88)))) - 0.1, a.y - 0.5), a.x - 0.52); ' + sdf('min(d1, d2) - 0.04') },
  arrow: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let x = abs(p.x); ' + sdf('max(abs((x + p.y - 0.55) * 0.7071) - 0.14, x - 0.68) - 0.04') },
  bang: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let d1 = max(abs(p.x) - mix(0.1, 0.24, smoothstep(-0.3, 0.8, p.y)), max(-0.24 - p.y, p.y - 0.8)); ' + sdf('min(d1, length(p - vec2f(0, -0.62)) - 0.17) - 0.03') },
  what: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'let q = p - vec2f(0, 0.36); let a = atan2(q.x, q.y); var d1 = select(9.0, abs(length(q) - 0.34) - 0.1, a > -1.9 && a < 2.4); d1 = min(d1, max(abs(p.x) - 0.1, abs(p.y + 0.1) - 0.15)); d1 = min(d1, length(p - vec2f(0.13, 0.06)) - 0.12); ' + sdf('min(d1, length(p - vec2f(0, -0.6)) - 0.13) - 0.02') },
  rune: { n: 6, add: 0.35, cut: 0.36, soft: 0.2, draw: `var d = 9.0; let far = vec2f(2.99, 3.99); for (var i = 0.0; i < 4.0; i += 1.0) {
      var a = floor(vec2f(h1(s * 11.0 + i), h1(s * 17.0 + i * 3.0)) * far); var b = floor(vec2f(h1(s * 23.0 + i * 5.0), h1(s * 31.0 + i * 7.0)) * far); if (i < 1.0) { a = vec2f(floor(h1(s) * 2.99), 0); b = vec2f(a.x, 3); }
      a = (a - vec2f(1, 1.5)) * vec2f(0.42, 0.46); b = (b - vec2f(1, 1.5)) * vec2f(0.42, 0.46); let u = p - a; let w = b - a; d = min(d, length(u - w * clamp(dot(u, w) / max(dot(w, w), 1e-3), 0.0, 1.0)) - 0.055); }
    return vec4f(p, clamp(-d * 14.0, 0.0, 1.0), max(edge(d), 0.3 * exp(-max(d, 0.0) * 8.0) * smoothstep(1.0, 0.8, max(abs(p.x), abs(p.y)))));` },
  shard: { n: 2, cut: 0.4, soft: 0.14, lit: 1, box: [-0.42, -1, 0.42, 1], draw: 'let y = p.y * 0.5 + 0.5; let k = 0.3 + 0.12 * s; let d = abs(p.x) - 0.34 * min(y / k, (1.0 - y) / (1.0 - k)); let right = p.x + (y - 0.5) * 0.22 * (s - 0.5) > 0.0; return vec4f(select(-0.65, 0.65, right), select(-0.45, 0.45, y > k), select(0.1, 0.55, right), clamp(0.5 - d * 6.0, 0.0, 1.0));' },
  hex: { n: 1, add: 0.4, cut: 0.05, soft: 0.6, draw: 'let q = abs(p); let d = max(dot(q, vec2f(0.5, 0.8660254)), q.x) - 0.84; return vec4f(p, smoothstep(0.04, 0.0, abs(d)), clamp(max(1.0 - abs(d) / 0.09, select(0.0, 0.25 + d * 0.15, d < 0.0)), 0.0, 1.0));' },
  square: { n: 1, cut: 0.4, soft: 0.16, draw: sdf('max(abs(p.x), abs(p.y)) - 0.86') },
  // marks
  crack: { n: 2, add: 0.4, cut: 0.05, soft: 0.5, draw: `let r = length(p); var f = 1.0 - r / 0.13; for (var i = 0.0; i < 9.0; i += 1.0) {
      let a = (i + 0.75 * h1(i + s * 9.0)) * 0.698; let len = mix(0.5, 0.98, h1(i * 2.0 + s * 5.0)); let e = vec2f(cos(a), sin(a)); let x = dot(p, e); if (x < 0.0) { continue; }
      let y = dot(p, vec2f(-e.y, e.x)) - (tn(vec2f(x * 7.0, i + s * 9.0), 99.0) - 0.5) * 0.34 * x - (tn(vec2f(x * 19.0, i + s * 9.0 + 40.0), 99.0) - 0.5) * 0.09 * min(1.0, x * 4.0); f = max(f, (1.0 - abs(y) / (0.075 * max(1.0 - x / len, 0.0) + 0.004)) * step(x, len));
      let bx = x - len * 0.42; if (bx > 0.0) { f = max(f, (1.0 - abs(y - bx * select(-0.75, 0.75, h1(i + s) > 0.5)) / (0.045 * max(1.0 - bx / 0.34, 0.0) + 0.002)) * step(bx, 0.34)); } }
    return vec4f(p, smoothstep(0.75, 0.0, r), clamp(f, 0.0, 1.0));` },
  scorch: { n: 1, cut: 0.02, soft: 0.8, draw: 'let r = length(p); let a = clock(p); let k = tn(vec2f(a * 34.0, 0.5), 34.0) * 0.6 + tn(vec2f(a * 80.0, 5.5), 80.0) * 0.4; let n = fbm(p * 4.0 + 3.0); return vec4f(p, smoothstep(0.5, 0.0, r) * n, clamp(smoothstep(1.0, 0.1, r / mix(0.62, 1.0, k)) * (0.65 + 0.6 * n), 0.0, 1.0));' },
  splat: { n: 4, cut: 0.4, soft: 0.14, lit: 1, draw: 2 },
  pool: { n: 3, cut: 0.4, soft: 0.12, lit: 1, draw: 'let r = length(p) + (fbm(p * 1.1 + s * 11.0) - 0.5) * 0.8 + (tn(p * 6.0 + s * 5.0, 99.0) - 0.5) * 0.1; return vec4f(0, 0, 0.5, smoothstep(0.9, 0.62, r) * smoothstep(1.0, 0.9, length(p)));' },
  blob: { n: 1, hazy: 1, cut: 0, soft: 1, draw: 'let k = 1.0 - min(dot(p, p), 1.0); return vec4f(p, k, k * k);' },
  foot: { n: 1, cut: 0.35, soft: 0.3, draw: 'let d1 = (length((p - vec2f(0, 0.3)) / vec2f(0.36, 0.55)) - 1.0) * 0.36; let d2 = (length((p - vec2f(0, -0.6)) / vec2f(0.27)) - 1.0) * 0.27; let sole = min(d1, d2); return vec4f(p, 0.5, max(0.84 * edge(sole + 0.02), edge(max(sole, 0.05 - abs(fract(p.y * 4.0) - 0.5) * 0.22))));' },
  paw: { n: 1, cut: 0.35, soft: 0.3, draw: 'let q = vec2f(abs(p.x), p.y); var d = (length((p - vec2f(0, -0.25)) / vec2f(0.42, 0.34)) - 1.0) * 0.34; d = min(d, (length((q - vec2f(0.2, 0.52)) / vec2f(0.14, 0.2)) - 1.0) * 0.14); d = min(d, (length((q - vec2f(0.55, 0.2)) / vec2f(0.13, 0.18)) - 1.0) * 0.13); return vec4f(p, 0.5, edge(d));' },
  claw: { n: 1, add: 0.4, cut: 0.1, soft: 0.4, draw: 'var f = 0.0; for (var i = -1.0; i < 1.5; i += 1.0) { let x = p.x - i * 0.5 - p.y * 0.18 + p.y * p.y * 0.2; f = max(f, 1.0 - abs(x) / (0.15 * clamp(1.0 - pow(abs(p.y + i * 0.08) / 0.92, 2.0), 0.0, 1.0) + 1e-3)); } return vec4f(p, smoothstep(0.3, 0.8, f), clamp(f, 0.0, 1.0));' },
  hole: { n: 1, cut: 0.05, soft: 0.6, draw: 'let r = length(p); let k = tn(vec2f(clock(p) * 13.0, 1.5), 13.0); return vec4f(p, smoothstep(0.3, 0.2, r), max(smoothstep(0.42, 0.24, r), 0.55 * smoothstep(0.35 + 0.6 * k, 0.2, r)));' },
} satisfies Record<string, Sprite>

export type SpriteName = keyof typeof table
export const SPRITES = table as Record<SpriteName, Sprite>
/** First layer of each picture. */
export const LAYER = {} as Record<SpriteName, number>
export let LAYERS = 0
for (const k in SPRITES) { LAYER[k as SpriteName] = LAYERS; LAYERS += SPRITES[k as SpriteName].n }

part('sprites', /* wgsl */`
#include maths
fn uh(a: u32) -> u32 { var x = a; x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; return x ^ (x >> 16u); }
fn h1(n: f32) -> f32 { return f32(uh(bitcast<u32>(n + 1.5))) / 4294967295.0; }
fn h2(i: vec2f) -> f32 { let q = vec2i(floor(i)); return f32(uh((u32(q.x) * 1597334677u) ^ uh(u32(q.y) + 77u))) / 4294967295.0; }
fn h3(i: vec3f) -> f32 { let q = vec3i(floor(i)); return f32(uh((u32(q.x) * 1597334677u) ^ uh((u32(q.y) + 77u) ^ uh(u32(q.z) + 991u)))) / 4294967295.0; }
/// Smooth noise that repeats along x after w.
fn tn(p: vec2f, w: f32) -> f32 { let i = floor(p); let q = fract(p); let f = q * q * (3.0 - 2.0 * q); let a = wrap(i.x, w); let b = wrap(i.x + 1.0, w); return mix(mix(h2(vec2f(a, i.y)), h2(vec2f(b, i.y)), f.x), mix(h2(vec2f(a, i.y + 1.0)), h2(vec2f(b, i.y + 1.0)), f.x), f.y); }
fn fbm(at: vec2f) -> f32 { var p = at; var s = 0.0; var a = 0.5; for (var i = 0; i < 4; i++) { s += a * tn(p, 4096.0); p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
fn edge(d: f32) -> f32 { return clamp(0.45 - d * 3.2, 0.0, 1.0); }
/// How far round the middle a place is, 0..1.
fn clock(p: vec2f) -> f32 { return atan2(p.y, p.x) / 6.2831853 + 0.5; }
`)
/**
 * many is always 1, but the compiler does not know: written out one after the other these loops take a driver four seconds to translate, as loops a tenth of one.
 * For the same reason whatever is long is called in one place: compilers write a function out wherever it is called.
 */
const SOLID = /* wgsl */`#include sprites
fn vn(p: vec3f) -> f32 { let i = floor(p); let q = fract(p); let f = q * q * (3.0 - 2.0 * q); let e = vec2f(0, 1); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
/// Distance to a heap of balls: big ones around the middle, small ones on top of them.
fn lump(p: vec3f, s: f32, fine: f32) -> f32 {
  var d = length(p) - 0.38; let n = select(7.0, 10.0, fine > 0.5) * m.many;
  for (var i = 0.0; i < n; i += 1.0) { let y = 1.0 - 2.0 * (i + 0.5) / n; let r = sqrt(1.0 - y * y); let a = i * 2.39996 + s * 2.1 + h1(i + s * 31.0) * 1.3; d = smin(d, length(p - vec3f(cos(a) * r, y, sin(a) * r) * mix(0.3, 0.52, h1(i * 3.0 + s * 7.0))) - mix(0.24, 0.4, h1(i * 5.0 + s * 3.0)), 0.07); }
  if (fine < 0.5) { return d; }
  for (var i = 0.0; i < 26.0 * m.many; i += 1.0) { let y = 1.0 - 2.0 * (i + 0.5) / 26.0; let r = sqrt(1.0 - y * y); let a = i * 2.39996 + s * 4.7 + h1(i + s * 13.0) * 1.1; d = smin(d, length(p - vec3f(cos(a) * r, y, sin(a) * r) * mix(0.5, 0.7, h1(i * 3.0 + s * 17.0))) - mix(0.08, 0.21, h1(i * 5.0 + s * 23.0)), 0.1); }
  return d + (vn(p * 4.2 + s * 9.0) - 0.5) * 0.1;
}
fn cloud(p: vec2f, s: f32, fine: f32) -> vec4f {
  var sum = 0.0; var z = 0.0; var w = 0.0; let dz = 1.9 / 32.0;
  for (var i = 0.0; i < 32.0 * m.many; i += 1.0) { let h = 0.95 - (i + 0.5) * dz; let r = smoothstep(0.04, -0.12, lump(vec3f(p, h), s, fine)); let t = exp(-sum * 7.0); sum += r * dz; z += h * r * t; w += r * t; }
  if (w < 1e-4) { return vec4f(0); }
  let q = vec3f(p, z / w); let e = mix(0.03, 0.075, fine); var h = vec3f(0); var d = 0.0; var n = vec3f(0); var open = 0.0;
  for (var j = -1; j < 4 * i32(m.many); j++) { // the place, a step to three sides, and one outwards: how much stands in the way there
    if (j == 3) { n = normalize(h - d + 1e-5); } let l = lump(q + select(e * vec3f(vec3i(j) == vec3i(0, 1, 2)), n * 0.2, j == 3), s, fine); if (j < 0) { d = l; } else if (j < 3) { h[j] = l; } else { open = clamp((l - d) / 0.2, 0.0, 1.0); } }
  n = normalize(mix(n, normalize(q + 1e-4), 0.3)); return vec4f(n.xy, clamp((1.0 - open) * 2.2, 0.0, 1.0), 1.0 - exp(-sum * 2.2));
}`
const FLAT = /* wgsl */`#include sprites
fn soft2(p: vec2f) -> f32 { return tn(p, 4096.0) * 0.68 + tn(mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 7.3, 4096.0) * 0.32; }
fn hill(p: vec2f, s: f32, kind: i32) -> f32 {
  if (kind == 0) { var q = p * 0.95 + s * 17.0; q += (vec2f(soft2(q * 1.2), soft2(q * 1.2 + 31.0)) - 0.5) * 1.7; var f = soft2(q * vec2f(2.1, 1.3)); f = mix(f, 1.0 - abs(2.0 * f - 1.0), 0.55); let r = length(p) + (soft2(p * 1.6 + s * 5.0) - 0.5) * 0.7; return clamp(smoothstep(0.98, 0.0, r) * smoothstep(0.18, 0.85, f) * 1.3, 0.0, 1.0); }
  if (kind == 1) { var f = 0.0; for (var i = 0.0; i < 15.0; i += 1.0) { let a = h1(i + s * 13.0) * 6.2831853; let r = pow(h1(i * 3.0 + s * 5.0), 0.7) * 0.72; let z = mix(0.09, 0.3, pow(h1(i * 7.0 + s), 1.5)) * (1.0 - r * 0.5); let e = vec2f(cos(a), sin(a)); let q = p - e * r; let u = vec2f(dot(q, e) * 0.62, dot(q, vec2f(-e.y, e.x))); f += exp(-dot(u, u) / (z * z) * 1.3); } return 1.0 - exp(-f * 0.85); }
  var d = length(p * vec2f(1, 1.08)) - 0.36;
  for (var i = 0.0; i < 9.0; i += 1.0) { let b = (i + 0.8 * h1(i + s * 13.0)) * 0.698; let q = mix(0.36, 0.66, h1(i * 3.0 + s * 5.0)); let e = vec2f(cos(b), sin(b)); d = smin(d, length(p - e * q) - mix(0.2, 0.08, (q - 0.36) / 0.3), 0.16); d = smin(d, length(p - e * clamp(dot(p, e), 0.0, q)) - 0.045, 0.1); }
  for (var i = 0.0; i < 8.0; i += 1.0) { let b = h1(i + s * 23.0) * 6.2831853; d = min(d, length(p - vec2f(cos(b), sin(b)) * mix(0.66, 0.88, h1(i * 3.0 + s * 7.0))) - mix(0.03, 0.085, h1(i * 5.0 + s))); } return clamp(0.45 - d * 2.4, 0.0, 1.0);
}
fn bump(p: vec2f, s: f32, kind: i32) -> vec4f { let e = select(0.03, 0.09, kind == 0); var h = vec3f(0); for (var j = 0; j < 3 * i32(m.many); j++) { h[j] = hill(p + e * vec2f(vec2i(j) == vec2i(1, 2)), s, kind); }
  let f = h.x; let k = (f - h.yz) / e * select(select(0.4, 0.55, kind == 1), 0.8, kind == 0); return vec4f(k / sqrt(1.0 + dot(k, k)), select(smoothstep(0.55, 0.95, f), 1.0 - f, kind == 0), f); }`

/** Four kinds of noise that repeat: two smooth ones, billows, and cells. Shared by everything that burns, drifts or crackles. */
const NOISE = /* wgsl */`#include sprites
fn lean(c: vec2f, s: f32) -> vec2f { let a = h2(c + s) * 6.2831853; return vec2f(cos(a), sin(a)); }
fn pn(p: vec2f, w: f32, s: f32) -> f32 { let i = floor(p); let f = fract(p); let k = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); let a = wrap2(i, w); let b = wrap2(i + 1.0, w); return 0.5 + 0.72 * mix(mix(dot(lean(a, s), f), dot(lean(vec2f(b.x, a.y), s), f - vec2f(1, 0)), k.x), mix(dot(lean(vec2f(a.x, b.y), s), f - vec2f(0, 1)), dot(lean(b, s), f - 1.0), k.x), k.y); }
fn pf(uv: vec2f, first: f32, s: f32) -> f32 { var r = 0.0; var a = 0.5; var w = first; for (var i = 0; i < 5; i++) { r += a * pn(uv * w, w, s + f32(i) * 57.0); w *= 2.0; a *= 0.5; } return r / 0.96875; }
fn cell(uv: vec2f, w: f32) -> f32 { let p = uv * w; let i = floor(p); let f = fract(p); var d = 9.0; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { let o = vec2f(f32(x), f32(y)); let c = wrap2(i + o, w); let r = o + vec2f(h2(c + 300.0), h2(c + 700.0)) - f; d = min(d, dot(r, r)); } } return sqrt(d); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  var b = 0.0; var a = 0.5; var w = 5.0; for (var i = 0; i < 4; i++) { b += a * abs(pn(uv * w, w, 900.0 + f32(i) * 31.0) * 2.0 - 1.0) * 1.35; w *= 2.0; a *= 0.5; }
  return vec4f(smoothstep(0.2, 0.8, pf(uv, 4.0, 0.0)), smoothstep(0.2, 0.8, pf(uv, 4.0, 500.0)), clamp(b * 1.7, 0.0, 1.0), clamp(1.0 - cell(uv, 7.0) * 0.75 - cell(uv, 15.0) * 0.25, 0.0, 1.0));
}`

/** A moving picture from the library. Its frames become layers after the built-in ones. */
export interface Book { map: Texture; cols: number; rows: number; frames: number; /** Smoke in greys, flames as heat, or smoke with fire in it. */ kind: 0 | 1 | 2 }
const BOOK = /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let s = textureSampleLevel(map, mapS, (vec2f(wrap(m.nth, m.grid.x), floor(m.nth / m.grid.x)) + vec2f(uv.x, 1.0 - uv.y)) / m.grid, 0); let l = max3(s.rgb); let k = l / max(s.a, 0.02); let e = abs(uv - 0.5); let rim = smoothstep(0.5, 0.48, max(e.x, e.y));
  if (m.kind == 1.0) { return vec4f(0.5, 0.5, l * l, l * rim); } return vec4f(0.5, 0.5, select(smoothstep(0.12, 0.85, k), clamp(1.0 - k * 1.25, 0.0, 1.0), m.kind == 0.0), s.a * rim);
}`

const u = <T>(value: T) => ({ value })
/** All pictures of effects on the card, and what paints them. */
export class Atlas {
  /** One layer for each. */ readonly pictures: Sheet; readonly noise: Sheet; /** Translate these first and nothing has to wait for paint(). */ readonly shaders: Shader[]
  /** size: width of a picture in pixels. */
  constructor(readonly pipe: Pipeline, size: number, books: Book[]) {
    const P = pipe.gpu.pictures, mips = (n: number) => Math.floor(Math.log2(n)) + 1, own = () => ({ nth: u(0), kind: u(0), many: u(1), like: u(0) }), names = Object.keys(SPRITES) as SpriteName[]
    const some = (solid: boolean) => { const l = names.map((k, i) => [k, i] as const).filter(([k]) => !!SPRITES[k].solid === solid && typeof SPRITES[k].draw === 'string'); return `${solid ? SOLID : FLAT}\n${l.map(([k]) => `fn d_${k}(p: vec2f, s: f32) -> vec4f { ${SPRITES[k].draw} }`).join('\n')}
fn drawn(p: vec2f, s: f32) -> vec4f { switch i32(m.kind) { ${l.map(([k, i]) => `case ${i}: { return d_${k}(p, s); }`).join(' ')} default: { return ${solid ? 'cloud(p, s, m.like)' : 'bump(p, s, i32(m.like))'}; } } }
fn paint(uv: vec2f, px: vec2f) -> vec4f { let p = uv * 2.0 - 1.0; let c = drawn(p, m.nth); return vec4f(c.xy * 0.5 + 0.5, c.z, c.w * smoothstep(1.0, 0.95, max(abs(p.x), abs(p.y)))); }` }
    this.pictures = P.sheet('pictures for effects', size, size, 'rgba8unorm', { layers: LAYERS + books.reduce((n, b) => n + b.frames, 0), dim: '2d-array', mips: mips(size) }); this.noise = P.sheet('noise for effects', 256, 256, 'rgba8unorm', { mips: mips(256), repeat: true })
    this.shaders = [effect('clouds for effects', some(true), own()), effect('pictures for effects', some(false), own()), effect('noise for effects', NOISE), ...(books.length ? [effect('flipbooks', BOOK, { ...own(), grid: u(new Vector2()), map: u<Texture | null>(books[0].map) })] : [])]
  }
  /** The flipbooks are used up by it. */
  paint(books: Book[]) {
    const { pipe, pictures, noise, shaders: [solid, flat, noisy, book] } = this, on = (x: Shader, kind: number, nth: number, side: number, like = 0) => { const u = x.uniforms; u.kind.value = kind; u.nth.value = nth; u.like.value = like; pipe.paint(x, pictures, { side }) }
    Object.entries(SPRITES).forEach(([k, s], i) => { for (let v = 0; v < s.n; v++) on(s.solid ? solid : flat, i, v, LAYER[k as SpriteName] + v, +s.draw || 0) })
    let at = LAYERS; for (const b of books) { book.uniforms.map.value = b.map; book.uniforms.grid.value.set(b.cols, b.rows); for (let f = 0; f < b.frames; f++) on(book, b.kind, f, at++); b.map.dispose(); (b.map.image as ImageBitmap).close() }
    pipe.paint(noisy, noise); for (const s of [pictures, noise]) pipe.gpu.pictures.halve(s.tex); for (const x of this.shaders) x.dispose()
  }
}
