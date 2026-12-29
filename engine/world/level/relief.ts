// Scanned surfaces seen from very near: no repeat that shows, plates and tiles that each are another piece of the scan, chips with an
// edge and a depth, paint that takes a colour while its rust stays rust, runs of rust, and frost.

export interface Relief {
  /** Metres from the highest to the deepest place. */ deep?: number
  /** Relief stronger than scanned: edges must catch the light of a torch. */ bump?: number
  /** Tiles in one repeat, tiles until the pattern comes again, and where the first joint lies. */ tiles?: number; again?: number; from?: [number, number]
  /** What is paint and takes the tint: brightness from, to, and how brown it may be from, to. Without it everything takes it. */ paint?: [number, number, number, number]
}
/** The library's worn surfaces, and what the older ones gain by the same means. */
export const RELIEF: Record<string, Relief> = {
  steel_white_chipped: { deep: 0.004, bump: 1.7, paint: [0.2, 0.34, 0.3, 0.5] }, steel_pale_rusted: { deep: 0.004, bump: 1.7, paint: [0.14, 0.26, 0.2, 0.4] }, steel_grey_rusted: { deep: 0.004, bump: 1.5, paint: [0.02, 0.05, 0.22, 0.42] }, steel_dark_worn: { bump: 1.6 }, steel_framed_rusted: { deep: 0.03, bump: 1.5, tiles: 3, paint: [0.02, 0.05, 0.25, 0.45] },
  plaster_chipped: { deep: 0.008, bump: 1.4, paint: [0.12, 0.22, 0.2, 0.35] }, plaster_flaking: { deep: 0.012, bump: 1.4, paint: [0.02, 0.05, 0.28, 0.42] }, plaster_fallen: { deep: 0.02, bump: 1.3, paint: [0.14, 0.26, 0.2, 0.36] }, paint_cracked: { deep: 0.004, bump: 1.6, paint: [0.02, 0.05, 0.4, 0.6] }, wallpaper_decrepit: { bump: 1.5 },
  concrete_stained: { deep: 0.012, bump: 1.4 }, concrete_boarded: { deep: 0.006, bump: 1.5 }, concrete_broken: { deep: 0.03, bump: 1.4, paint: [0.01, 0.03, 0.22, 0.4] }, tiles_cracked: { deep: 0.007, bump: 1.4, tiles: 12, paint: [0.12, 0.24, 0.25, 0.45] }, tiles_grimy: { bump: 1.5, tiles: 4 }, vinyl_checker_worn: { bump: 1.6, tiles: 4, again: 2, from: [0, 0.18] }, floor_damaged: { bump: 1.5 },
  concrete_worn: {}, concrete: {},
  steel_tread_dirty: { deep: 0.004, bump: 1.5 }, corrugated_flaking: { bump: 1.6 }, frost_crust: { deep: 0.015, bump: 1.5 },
}
/** Surfaces that have no direction and no rows: two copies of them are mixed by place. */
export const LOOSE = /^(plaster_|paint_cracked|wallpaper|concrete_|floor_damaged|frost_|steel_(white|pale|grey|dark))/

// The pieces below stand in the hook of surface.ts and share its names.
export const RELIEF_DEFS = /* wgsl */`
/// Which piece of the scan lies at a place: u and v two places on the picture and k how much of the second is mixed in, x and y how they change from pixel to pixel, turn -1 where it is mirrored,
/// tilt how a plate leans, edge metres to its edges, seam how much of a joint is here, tone a chance for each plate.
struct Lie { u: vec2f, v: vec2f, x: vec2f, y: vec2f, tilt: vec2f, edge: vec2f, k: f32, turn: f32, seam: f32, tone: f32 }
fn scan(t: texture_2d<f32>, s: sampler, l: Lie) -> vec4f { let a = textureSampleGrad(t, s, l.u, l.x, l.y); if (l.k <= 0.004) { return a; } return mix(a, textureSampleGrad(t, s, l.v, l.x, l.y), l.k); }`
/** Which piece of the scan lies here, and its colour, with paint told from what is under it. DEEP: the blue of the third picture is how deep a place lies. */
export const RELIEF_LAY = /* wgsl */`
  var lie = Lie(uv, vec2f(0), dpdx(uv), dpdy(uv), vec2f(0), vec2f(9), 0.0, 1.0, 0.0, 0.5);
#if ARC
  let own = 3.7;
#else
  let own = floor(dot(v.at.xz, facing.xz) * 1.7 + 0.37) * 7.9 + floor(facing.x * 2.0 + facing.z + 0.5) * 23.7;
#endif
  var off = 0.0;
#if PLATES
  {
    var cell = (uv - m.scan.xy) / m.plate.xy;
#if BOND
    cell.x += 0.5 * wrap(floor(cell.y), 2.0);
#endif
#if PAIR
    c *= select(1.0, m.pair, wrap(floor(cell.x) + floor(cell.y), 2.0) > 0.5);
#endif
    let f = fract(cell); let id = floor(cell) + own; let a = lvHash(id); let b = lvHash(id + 17.3); lie.tone = lvHash(id.yx + 5.1);
    if (m.plate.w > 0.0) { lie.u += floor(vec2f(a, b) * m.plate.w) / m.plate.w; } else { lie.turn = select(1.0, -1.0, lie.tone < 0.5); lie.u = vec2f(uv.x * lie.turn, uv.y) + vec2f(a, b); lie.x.x *= lie.turn; lie.y.x *= lie.turn; }
    lie.edge = min(f, 1.0 - f) * m.plate.xy * m.scan.w; lie.tilt = (vec2f(a, b) - 0.5) * 0.035;
    if (m.plate.z > 0.0) { let w = fwidth(cell) * m.plate.xy * m.scan.w; let j = smoothstep(m.plate.z * 0.5 + w, vec2f(m.plate.z * 0.25), lie.edge); lie.seam = max(j.x, j.y) * min(1.0, m.plate.z / max(w.x + w.y, 1e-4)); lie.tilt += smoothstep(vec2f(m.plate.z * 1.4 + 0.004), vec2f(m.plate.z * 0.5), lie.edge) * select(vec2f(1), vec2f(-1), f < vec2f(0.5)) * 0.45; }
#if BOND
    { let w = fwidth(cell) * m.plate.xy * m.scan.w; lie.tilt += smoothstep(vec2f(0.015), vec2f(0.012), lie.edge) * smoothstep(vec2f(0.012), vec2f(0.004), w) * select(vec2f(1), vec2f(-1), f < vec2f(0.5)) * 0.34;
#if LEVEL
      off = step(lvHash(id * 1.31 + 2.0) + 0.16 * lvHash(id + 9.0), lvYears(v.at.xz + facing.xz * 0.3, lvStorey(v.at.y)).x * (0.012 + 1.3 * smoothstep(0.66, 0.92, lvNoise(floor(cell) * vec2f(0.11, 0.065) + own)))); lie.tilt *= 1.0 - off; lie.seam *= 1.0 - off;
#endif
    }
#endif
    lie.tilt.x *= lie.turn;
  }
#elif MIXED
  if (m.fine > 0.3) { let k = lvNoise((uv * m.scan.w + own) * 0.42) * 7.0; let i = floor(k); lie.u = uv + vec2f(lvHash(vec2f(i, own)), lvHash(vec2f(i + 3.0, own))); lie.v = uv + vec2f(lvHash(vec2f(i + 1.0, own)), lvHash(vec2f(i + 4.0, own))); lie.k = smoothstep(0.36, 0.64, k - i); }
#endif
#if DEEP
  if (m.fine > 0.8) { // from very near one looks into the holes
    let far = length(apart); let k = m.scan.z * smoothstep(3.4, 1.6, far); let n = dot(apart, facing) / far; let j = lie.x.x * lie.y.y - lie.y.x * lie.x.y;
    if (k > 0.0 && n > 0.12 && abs(j) > 1e-12) {
      let A = dpdx(v.rel); let B = dpdy(v.rel); let T = (A * lie.y.y - B * lie.x.y) / j; let U = (B * lie.x.x - A * lie.y.x) / j; let e = apart / far; let run = vec2f(dot(e, T) / dot(T, T), dot(e, U) / dot(U, U)) / -n * k; var at = 0.0; var was = 0.0;
      for (var i = 0; i < 6; i++) { let low = 1.0 - textureSampleGrad(ormMap, ormMapS, select(lie.u, lie.v, lie.k > 0.5) + run * at, lie.x, lie.y).b; if (low <= at) { break; } was = at; at += 0.1667; } at = mix(was, at, 0.5); lie.u += run * at; lie.v += run * at;
    }
  }
#endif
#if MAP
  {
    let t = scan(map, mapS, lie);
#if PAINTED
    let l = lum(t.rgb); let k = (t.r - t.b) / (t.r + t.b + 0.02); mask = smoothstep(m.paint.x, m.paint.y, l) * (1.0 - smoothstep(m.paint.z, m.paint.w, k));
#endif
    c = t.rgb * mix(vec3f(1), m.color, mask); s.alpha *= t.a;
  }
#endif`
/** What bolts, joints and cold leave on it: keep is runs of rust, frost, and grime from hands and shoulders. */
export const RELIEF_AGE = /* wgsl */`
  var rust = 0.0; var frost = 0.0;
#if RUNS
  if (up < 0.5) { let x = select(0.2, lie.edge.x, lie.edge.x < 8.0); let thin = lvNoise(vec2f(q.x * 46.0, q.y * 1.1)) * 0.6 + lvNoise(vec2f(q.x * 17.0, q.y * 0.5 + 9.0)) * 0.4; rust = m.keep.x * smoothstep(0.52, 0.8, thin + 0.2 * smoothstep(0.16, 0.02, x) - 0.12) * (0.35 + 0.65 * smoothstep(0.22, 0.03, x)) * smoothstep(0.25, 0.7, lvNoise(q * 0.8 + 3.0) + 0.2); c = mix(c, vec3f(0.13, 0.058, 0.026) * (0.6 + 0.8 * fine), rust * 0.75); }
#endif
#if LEVEL && HANDS
  if (up < 0.5) { let band = smoothstep(0.34, 0.0, abs(high - 0.98)) * 0.7 + smoothstep(0.42, 0.05, high); let rub = smoothstep(0.5, 0.78, lvNoise(vec2f(q.x * 2.3, q.y * 26.0)) * 0.55 + lvNoise(q * vec2f(1.1, 3.0) + 7.0) * 0.45 + 0.08); c *= 1.0 - m.keep.z * band * rub * 0.55; }
#endif
#if LEVEL && FROST
  {
    var at = max(select(0.0, 1.0 - smoothstep(0.0, 1.3, select(0.0, 1.0 - edge, edge < 1.0)), up > 0.5), max(smoothstep(1.3, 0.0, tall - high), max(smoothstep(1.0, 0.0, high), edge))); at = max(at, smoothstep(0.2, 0.0, min(lie.edge.x, lie.edge.y)) * 0.55);
    let f = lvNoise(q * 1.7 + 4.0) * 0.42 + lvNoise(q * 6.0) * 0.28 + lvNoise(q * 23.0) * 0.18 + lvNoise(q * 71.0) * 0.12; frost = smoothstep(0.0, 0.2, f - 1.0 + m.keep.y * (0.42 + 0.5 * at)); c = mix(c, vec3f(0.52, 0.6, 0.66) * (0.62 + 0.62 * f), frost * 0.92);
  }
#endif`
/** How it shines. */
export const RELIEF_SHINE = /* wgsl */`
#if ORM
  { let t = scan(ormMap, ormMapS, lie); s.ao = mix(1.0, t.r, m.aoPower); s.rough = mix(mix(s.rough * t.g, 0.95, max(lie.seam, rust * 0.8)), 0.42, frost); s.metal *= t.b * (1.0 - rust) * (1.0 - frost); }
#endif`
export const RELIEF_NORMAL = /* wgsl */`
  var dent = scan(normalMap, normalMapS, lie).xyz * 2.0 - 1.0;
#if NMAP == 2
  dent.z = sqrt(max(0.0, 1.0 - dot(dent.xy, dent.xy)));
#endif
  dent.x *= lie.turn; s.normal = dented(flat, ax, ay, dpdx(uv), dpdy(uv) * UP, vec3f((dent.xy * m.bump * (1.0 - 0.75 * frost) + lie.tilt) * side, dent.z));
#if BOND
  s.rough = mix(s.rough, 0.95, off);
#endif
#if FROST
  if (frost > 0.0) { let p = v.at.xz + v.at.yx * 1.31; let n = lvNoise(p * 60.0) * 0.6 + lvNoise(p * 150.0) * 0.4; s.normal = raised(s.normal, flat, ax, ay, vec2f(dpdx(n), dpdy(n) * UP) * 0.004 * frost); }
#endif`
