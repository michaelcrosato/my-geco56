// The surfaces buildings are made of: library textures laid in metres over whole walls and floors, with dirt, damp and change of tone.
import { Color, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import { clamp, toColor, type Tint } from '../../core/math'
import { hook, type Hook } from '../../gpu/shader'
import type { Uniforms } from '../../gpu/wgsl'
import { LOOSE, RELIEF, RELIEF_AGE, RELIEF_DEFS, RELIEF_LAY, RELIEF_NORMAL, RELIEF_SHINE } from './relief'

export interface Surf {
  /** Library material ('stone_blocks'), a kit's texture ('village/brick'), or nothing for plain paint. */ map?: string
  /** Metres one repeat covers. */ tile?: number
  tint?: Tint; /** Makes the whole surface lighter, 1 is as it is. */ light?: number; rough?: number; metal?: number; /** Strength of the relief. */ bump?: number
  glow?: Tint; power?: number
  /** Dirt that gathers low down and in corners, 0..1. */ grime?: number
  /** Large soft differences of tone, 0..1. */ tone?: number
  /** Puddles and damp on floors, 0..1. */ wet?: number
  /** Moss in the damp places, 0..1. */ moss?: number
  /** Paint that flakes off in patches, 0..1, and the colour of what is under it. */ peel?: number; under?: Tint
  /** The green paint of a scanned surface takes the tint; its rust stays rust. */ repaint?: boolean
  /** Sheets or tiles of this width and height in metres, each another piece of the picture, with a joint this wide between them. */ plate?: [w: number, h: number, joint?: number]
  /** Each row of them half a tile further than the one below, with broad broken edges; in old places some have come off. */ bond?: boolean; /** How bright every second one is beside the others: a chequered floor. */ pair?: number
  /** Runs of rust below bolts and joints, 0..1. */ runs?: number; /** Frost that grows from edges and corners, 0..1. */ frost?: number; /** Dark marks where hands and shoulders pass, 0..1. */ hands?: number
  /** The night sky over a place outside, down to the horizon. */ view?: View
  opacity?: number; both?: boolean; /** Holes where the map is empty. */ cut?: boolean
  /** Only the relief of the map, not its colours: smooth paint on plaster. */ plain?: boolean
  /** Laid on from three sides, for rock without a flat side. */ solid?: boolean
  /** Goes round a vault: dirt and damp follow the curve, and nothing of it is a floor. */ arc?: boolean
  /** Windows of a facade that light up at night: columns and rows in one repeat, the middle of the first one, and half their size as part of a cell. */ windows?: [number, number, number, number, number, number]
}
/** The three kinds of surface that need more than their pictures: SOLID is laid on from three sides, RELIEF bears to be looked at from very near, FACADE has windows. Colours: c is what the pictures say, before the tint of the piece. */
const SURFACE: Omit<Hook, 'uniforms'> = {
  name: 'level surface', defs: `#include patches
fn lvSome(at: f32, seed: f32, few: f32) -> f32 { return smoothstep(few, few + 0.12, lvNoise(vec2f(at, seed))); }
${RELIEF_DEFS}`, surface: /* wgsl */`
  let UP = $UP; let facing = normalize(spot.slope); let wall = select(-facing, facing, front); var c = m.color; var mask = 1.0;
#if ARC
  let up = 0.0;
#else
  let up = abs(wall.y);
#endif
#if RELIEF
${RELIEF_LAY}
#elif SOLID
  let P = v.at * m.solid.x; var tw = pow(abs(normalize(v.face)), vec3f(5)); tw /= tw.x + tw.y + tw.z; c *= textureSample(solidMap, solidMapS, P.zy).rgb * tw.x + textureSample(solidMap, solidMapS, P.xz).rgb * tw.y + textureSample(solidMap, solidMapS, P.xy).rgb * tw.z;
  { let a = (textureSample(solidNormal, solidNormalS, P.zy).xy * 2.0 - 1.0) * m.solid.y * tw.x; let b = (textureSample(solidNormal, solidNormalS, P.xz).xy * 2.0 - 1.0) * m.solid.y * tw.y; let d = (textureSample(solidNormal, solidNormalS, P.xy).xy * 2.0 - 1.0) * m.solid.y * tw.z; s.normal = normalize(normalize(v.face) + vec3f(0, a.y, a.x) + vec3f(b.x, 0, b.y) + vec3f(d.x, d.y, 0)); }
#elif MAP
  { let t = textureSample(map, mapS, uv); c *= t.rgb; s.alpha *= t.a; }
#endif
#if REPAINT
  { let k = max(smoothstep(-0.01, 0.05, c.g - c.r), 0.9 - 0.55 * smoothstep(0.64, 0.86, lvNoise(vec2f(v.at.x + v.at.z, v.at.y) * 1.3 + 3.0))); c = mix(c, (0.62 + 1.5 * dot(c, vec3f(0.2, 0.6, 0.2))) * 0.8 * m.color, k); } // most of its paint holds
#endif
#if ARC
  let q = uv * m.arc;
#else
  let flank = max(abs(wall.x), abs(wall.z)) > 0.98; let q = select(select(vec2f(v.at.x + v.at.z, v.at.y), vec2f(dot(v.at.xz, vec2f(wall.z, -wall.x)) + floor(dot(v.at.xz, wall.xz) * 0.83 + 0.37) * 7.9 + floor(wall.x * 2.0 + wall.z + 0.5) * 23.7, v.at.y), flank), v.at.xz, up > 0.5); // no two walls alike
#endif
  var low = 0.0; var edge = 1.0; var worn = select(0.75, 0.4, up > 0.5); var peel = 0.0; var wet = 0.0;
#if AGED
  let big = lvNoise(q * 0.23 + 7.3) * 0.6 + lvNoise(q * 0.71) * 0.4; let fine = lvNoise(q * 3.1);
#if LEVEL
  let storey = lvStorey(v.at.y); let high = v.at.y - lvFloor(storey); let ahead = v.at.xz + wall.xz * 0.3; let plan = lvAt(ahead, storey); let tall = select(lv.much.w, plan.a - 1.0, plan.a > 1.0);
  low = select(1.0 - smoothstep(0.0, 1.3, high + (big - 0.5) * 1.4), 0.0, up > 0.5); edge = 1.0 - smoothstep(0.0, select(0.35, 0.9, up > 0.5), plan.r + (fine - 0.5) * 0.35);
#if PEEL
  { // paint goes where water, hands and years get at it: some stretches of the ceiling line and the foot, one corner, the edges of doors
    if (up > 0.5) { worn = (1.0 - smoothstep(0.1, 0.9, lvAt(v.at.xz, storey).r)) * smoothstep(0.5, 0.62, lvNoise(q * 0.45 + 5.0)); }
    else { let at = q.x / 2.3; worn = max(max((1.0 - smoothstep(0.1, 1.0, tall - high)) * lvSome(at, 3.0, 0.5), (1.0 - smoothstep(0.0, 0.6, high)) * lvSome(at, 19.0, 0.52)), max((1.0 - smoothstep(0.1, 0.66, lvAt(v.at.xz + wall.xz * 0.7, storey).r)) * lvSome(at, 41.0, 0.56), smoothstep(-0.13, -0.04, lvAt(v.at.xz - wall.xz * 0.15, storey).r) * 0.75)); }
  }
#endif
#endif
#endif
#if GRIME
  c *= 1.0 + m.grime.y * (big - 0.5) * 0.9; let dirt = m.grime.x * saturate(max(low, edge * 0.8) * (0.55 + 0.6 * fine) + max(big - 0.62, 0.0) * 1.2); c = mix(c, c * vec3f(0.0963, 0.0702, 0.0426), dirt * 0.8);
#endif
#if MOSS
  { let k = m.grime.w * smoothstep(0.42, 0.72, big * 0.7 + max(low, edge) * 0.45 + fine * 0.18); c = mix(c, vec3f(0.09, 0.135, 0.035) * (0.6 + 0.9 * fine), k * 0.8); }
#endif
#if PEEL
  {
    let pq = q + (vec2f(lvNoise(q * 9.0), lvNoise(q * 9.0 + 31.0)) - 0.5) * 0.09; let n = lvNoise(pq * 1.9 + 13.0) * 0.5 + lvNoise(pq * 5.3) * 0.3 + lvNoise(pq * 15.0) * 0.14 + lvNoise(pq * 40.0) * 0.06; let t = 1.0 - m.peel.w * (0.14 + 0.72 * worn); let w = 0.028 + fwidth(n); peel = smoothstep(t - w, t + w, n);
    let under = mix(c * 0.66, m.peel.rgb * (0.7 + 0.35 * fine + 0.2 * lvNoise(q * 24.0)), 0.45) * (1.0 - 0.18 * smoothstep(t + 0.06, t, n)); c = mix(c * (1.0 - 0.1 * worn), under, peel * 0.9);
  }
#endif
#if WET
#if ARC // water that seeps through a vault runs down in broad streaks
  wet = m.grime.z * smoothstep(0.44, 0.66, lvNoise(vec2f(q.x * 1.9, q.y * 0.42 + 3.0)) * 0.55 + big * 0.35 + fine * 0.1);
#else
  if (up > 0.5) { wet = m.grime.z * smoothstep(0.5, 0.56, big * 0.86 + (1.0 - fine) * 0.1 + edge * 0.05); }
#endif
  c *= 1.0 - 0.45 * wet;
#endif
#if RELIEF
${RELIEF_AGE}
  s.albedo = c * mix(vec3f(1), v.color.rgb, mask) * (0.93 + 0.14 * lie.tone) * (1.0 - 0.85 * lie.seam);
#if BOND // bare mortar where a tile has come off
  s.albedo = mix(s.albedo, vec3f(0.19, 0.17, 0.145) * (0.55 + 0.8 * lvNoise(q * 21.0)), off);
#endif
${RELIEF_SHINE}
${RELIEF_NORMAL}
#else
  s.albedo = c * v.color.rgb;
#endif
  s.rough = mix(s.rough, 0.95, peel);
#if ARC
  s.rough = mix(s.rough, 0.16, wet * 0.85);
#else
  s.rough = mix(s.rough, 0.06, wet); s.normal = normalize(mix(s.normal, flat, wet * 0.94));
#endif
#if PEEL
  s.normal = raised(s.normal, flat, ax, ay, vec2f(dpdx(peel), dpdy(peel) * UP) * -0.0035);
#endif
#if FACADE && LEVEL && MAP // each window has its own light, by the place of its facade in the world
  if (lv.more.w > 0.02) {
    let g1 = (uv - m.panes.zw) * m.panes.xy + 0.5; let id = floor(g1); let f = abs(g1 - id - 0.5); let house = floor(dot(v.at.xz, abs(facing.xz)) * 0.5 + 0.21); let on = lvHash(id + house * 7.3); let k = lvHash(id.yx + house * 3.1 + 11.0);
    if (abs(facing.y) < 0.5 && on < 0.3) { s.glow += mix(vec3f(1, 0.72, 0.4), vec3f(0.75, 0.88, 1), step(0.8, k)) * ((0.3 + fract(k * 7.7)) * lv.more.w * smoothstep(m.pane.x, m.pane.x * 0.9, f.x) * smoothstep(m.pane.y, m.pane.y * 0.9, f.y) * (0.55 + 0.9 * dot(s.albedo, vec3f(0.5)))); }
  }
#endif`,
}
/** Makes (once) the three.js material of a surface. */
export class Surfaces {
  private made = new Map<string, MeshStandardMaterial>()
  /** How much detail: 0 plain, 0.6 without depth, 1 all. */ readonly fine: { readonly value: number }
  constructor(readonly g: Game) { this.fine = { get value() { return { low: 0, medium: 0.6 }[g.render.quality.name] ?? 1 } } }
  get(s: Surf): MeshStandardMaterial {
    const key = JSON.stringify(s); let m = this.made.get(key); if (!m) this.made.set(key, m = this.build(s)); return m
  }
  private splits = new Map<string, [MeshStandardMaterial, Color | undefined]>()
  /** The same surface as a material that others share, and its tint apart, so that all colours of one kind are drawn together. */
  split(s: Surf): [MeshStandardMaterial, Color | undefined] {
    const key = JSON.stringify(s); let x = this.splits.get(key); if (x) return x; const { tint, light, tile, ...bare } = s, rest = s.plate || s.solid || s.windows || s.arc ? { ...bare, tile } : bare; /* how large the picture lies is up to the shape, unless it is cut into sheets */ this.splits.set(key, x = [this.get(rest), tint === undefined && light === undefined ? undefined : toColor(tint ?? '#ffffff', new Color()).multiplyScalar(light ?? 1)]); return x
  }
  /** Metres one repeat covers. */
  tile(s: Surf) { return s.tile ?? (s.map ? this.g.assets.meta('material', s.map)?.tile : undefined) ?? 2 }
  /** Its average colour, for light that bounces off it. */
  color(s: Surf): Color { const c = toColor(s.tint ?? '#ffffff', new Color()), avg = s.map && !s.plain ? this.g.assets.meta('material', s.map)?.avg ?? KIT[s.map] : undefined; if (avg) c.multiply(new Color(avg)); return c.multiplyScalar(s.light ?? 1) }
  /** What it was when it was new: paint without a gap, tiles without a crack, a floor somebody has polished. */
  fresh(s: Surf): Surf {
    const { map = '' } = s, T = this.tile(s), avg = this.color(s), tint = (k: number) => { const c = avg.clone().multiplyScalar(k), top = Math.max(c.r, c.g, c.b); return top > 0.78 ? c.multiplyScalar(0.78 / top) : c }, plain = (k: number, bump: number, rough: number, o: Partial<Surf> = {}): Surf => ({ ...s, plain: true, light: undefined, tint: tint(k), bump, rough, metal: 0, tone: 0.06, runs: 0, hands: 0, ...o }), tiles = (n: number, joint: number): Surf['plate'] => [T / n, T / n, joint]
    if (/^(plaster_(chipped|flaking|fallen)|paint_cracked)$/.test(map)) return { ...s, map: undefined, tile: undefined, light: undefined, tint: tint(1.25), tone: 0.1, runs: 0, hands: 0 }
    if (/^steel_tread/.test(map)) return plain(1.5, 0.9, 0.5, { metal: 0.25 }); if (/^steel_/.test(map)) return plain(1.35, 0.05, 0.42); if (/^corrugated/.test(map)) return plain(1.35, 0.9, 0.5)
    if (/^tiles_cracked/.test(map)) return plain(1.35, 0.03, 0.17, { plate: tiles(12, 0.005) }); if (/^tiles_grimy/.test(map)) return plain(1.7, 0.04, 0.24, { plate: tiles(4, 0.006) }); if (/^vinyl_checker/.test(map)) return plain(2.1, 0.03, 0.26, { plate: tiles(4, 0.002), pair: 0.3 })
    if (/^(floor_damaged|concrete_(stained|broken|boarded|worn|rusty))/.test(map)) return plain(1.25, 0.25, 0.6, { tone: 0.14 }); if (/^wallpaper/.test(map)) return plain(1.4, 0.06, 0.85, { plate: [0.53, 9, 0.002] })
    return { ...s, light: (s.light ?? 1) * 1.25, tone: (s.tone ?? 0) * 0.5, runs: 0, hands: 0, ...(/^(wood_|parquet|planks_)/.test(map) ? { rough: 0.42 } : {}) }
  }
  has(s: Surf) { return !s.map || this.g.assets.has('material', s.map) || this.g.assets.has('texture', s.map) }
  private build(s: Surf): MeshStandardMaterial {
    if (s.view) return nightView(s.view, true)
    const a = this.g.assets, m = new MeshStandardMaterial({ color: toColor(s.tint ?? '#ffffff', new Color()).multiplyScalar(s.light ?? 1), roughness: s.rough ?? 0.85, metalness: s.metal ?? 0 }), T = (n: string) => a.has('texture', n) ? a.texture(n) : null; m.name = s.map ?? 'paint'; const u: Uniforms = {}, flags: Record<string, number> = { OWN_MAP: 1 }
    if (s.map) {
      const lib = a.meta('material', s.map), kit = !lib && a.has('texture', s.map); if (!lib && !kit) a.need('material', s.map, 'level style')
      const [c, n, r] = lib ? ['/color', '/normal', '/orm'] : ['', '_n', '_orm']; if (s.solid) { u.solidMap = { value: T(s.map + c) }; u.solidNormal = { value: T(s.map + n) }; u.solid = { value: new Vector2(1 / this.tile(s), (lib?.bump ?? 1) * (s.bump ?? 1)) }; flags.SOLID = 1; m.roughness = s.rough ?? lib?.rough ?? 0.9 } else {
      if (!s.plain) m.map = T(s.map + c); m.normalMap = T(s.map + n); const orm = T(s.map + r), metal = s.metal ?? lib?.metal ?? 0
      if (orm && !(s.plain && RELIEF[s.map]) /* a coat of paint covers those of what is under it */) { m.roughnessMap = m.metalnessMap = m.aoMap = orm; m.roughness = s.rough ?? 1; m.userData.rough = lib?.rough } m.metalness = metal; m.normalScale = new Vector2(1, 1).multiplyScalar((lib?.bump ?? 1) * (s.bump ?? 1) * (RELIEF[s.map]?.bump ?? 1)) }
    }
    if (s.glow !== undefined) { toColor(s.glow, m.emissive); m.emissiveIntensity = s.power ?? 2 }
    if (s.opacity !== undefined && s.opacity < 1) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false }
    if (s.both) m.side = 2
    if (s.cut) m.alphaTest = 0.5
    const win = s.windows, near = !s.solid && !win && !s.cut && s.map && (RELIEF[s.map] || s.plate || s.runs || s.frost || s.hands) && m.normalMap ? RELIEF[s.map] ?? {} : undefined; if (!(s.grime || s.tone || s.wet || s.moss || s.peel || s.repaint || s.solid || win || near)) return m
    // Only what this surface has gets into its shader.
    if (s.arc) u.arc = { value: this.tile(s) }; const has = { ARC: s.arc, GRIME: s.grime || s.tone, MOSS: s.moss, WET: s.wet, PEEL: s.peel, REPAINT: s.repaint, RUNS: near && s.runs, FROST: near && s.frost, HANDS: near && s.hands, PAINTED: near?.paint, PLATES: near && (near.tiles || s.plate), BOND: near && s.bond, PAIR: near && s.plate && s.pair !== undefined, MIXED: near && !near.tiles && !s.plate && LOOSE.test(s.map!), AGED: s.grime || s.tone || s.moss || s.wet || s.peel || near && (s.runs || s.frost || s.hands) }; for (const [k, v] of Object.entries(has)) if (v) flags[k] = 1
    if (near) {
      const k = this.tile(s), n = s.plate ? undefined : near.tiles, deep = m.roughnessMap && !m.metalness && near.deep; Object.assign(flags, { RELIEF: 1, OWN_ORM: 1, OWN_NMAP: 1 }); if (deep) flags.DEEP = 1
      u.plate = { value: n ? new Vector4(1 / n, 1 / n, 0, near.again ?? n) : s.plate ? new Vector4(s.plate[0] / k, s.plate[1] / k, s.plate[2] ?? 0, 0) : new Vector4(0, LOOSE.test(s.map!) ? 1 : 0, 0, 0) }; u.scan = { value: new Vector4(near.from?.[0] ?? 0, near.from?.[1] ?? 0, deep ? near.deep ?? 0 : 0, k) }; u.paint = { value: new Vector4(...(near.paint ?? [0, 0, 0, 0])) }; u.keep = { value: new Vector3(s.runs ?? 0, s.frost ?? 0, s.hands ?? 0) }; u.fine = this.fine; if (s.pair !== undefined) u.pair = { value: s.pair }
    }
    if (win) { flags.FACADE = 1; u.panes = { value: new Vector4(...win.slice(0, 4)) }; u.pane = { value: new Vector2(win[4], win[5]) } }
    const un = toColor(s.under ?? '#a39a88', new Color()); u.peel = { value: new Vector4(un.r, un.g, un.b, s.peel ?? 0) }; u.grime = { value: new Vector4(s.grime ?? 0, s.tone ?? 0, s.wet ?? 0, s.moss ?? 0) }
    return hook(m, { ...SURFACE, uniforms: u, flags })
  }
}
export type Liquid = 'water' | 'murk' | 'slime' | 'acid' | 'lava' | 'pit'
/** What lies in a basin: something that flows, or the bed of a track. */
export type Bed = Liquid | 'track'
/** clear: metres into which one sees. slope: how steep its ripples are. scum: how much drifts on it, and its colour. glow: what it gives off by itself. */
const LIQUIDS: Record<Liquid, { color: string; clear: number; slope: number; scum: number; film: string; glow: string }> = {
  water: { color: '#1b4a48', clear: 0.6, slope: 0.75, scum: 0, film: '#000000', glow: '#000000' }, murk: { color: '#17180c', clear: 0.17, slope: 1, scum: 0.85, film: '#4f4d35', glow: '#000000' }, slime: { color: '#3c6113', clear: 0.05, slope: 0.6, scum: 1.1, film: '#7f9a34', glow: '#1a2c04' }, acid: { color: '#6a9a14', clear: 0.12, slope: 0.8, scum: 0.8, film: '#9cc440', glow: '#5fae10' },
  lava: { color: '#1a0f0c', clear: 0, slope: 0, scum: 0, film: '#000000', glow: '#ff5a14' }, pit: { color: '#000000', clear: 0, slope: 0, scum: 0, film: '#000000', glow: '#000000' },
}
const liquids = new Map<string, MeshStandardMaterial>()
/** What one sees into: the bottom of it near by and at its sides, its own dark colour further down, and over that the lamps and the vault in its mirror. Ripples are sums of waves, so that no line of a pattern is seen in the mirror. */
const WET: Omit<Hook, 'uniforms'> = {
  name: 'liquid', defs: `#include patches, behind
/// Patches without corners, 0..1.
fn lqPatch(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(lvHash(i), lvHash(i + vec2f(1, 0)), u.x), mix(lvHash(i + vec2f(0, 1)), lvHash(i + vec2f(1, 1)), u.x), u.y); }
/// How steeply waves of one length stand, that run along d. fine: how large a pixel is.
fn lqWave(q: vec2f, d: vec2f, long: f32, high: f32, fine: f32) -> vec2f { let k = 6.2832 / long; return d * (high * cos(dot(q, d) * k + g.time * sqrt(9.8 * k) * 0.55) * smoothstep(long * 0.5, long * 0.12, fine)); }`, surface: /* wgsl */`
  let fine = spot.perPixel; let far = max(spot.depth, 1e-3); let thick = max(behindDepth(screenUv(v.clip)) - far, 0.0) * select(1.0, length(apart) / far, g.persp > 0.5); let see = exp(-thick / m.clear);
#if FLOW // u runs with the water
  let q = vec2f(uv.x - g.time * $FLOW, uv.y); let rub = q;
#else
  let q = v.at.xz + vec2f(0.04, 0.025) * g.time; let rub = v.at.xz;
#endif
  let warp = rub + 0.22 * vec2f(lqPatch(rub * 1.1 + 3.7), lqPatch(rub * 1.1 + 19.1)); let rough = m.slope * (0.35 + 1.3 * lqPatch(rub * 0.55 + 7.3));
  var w = lqWave(warp, vec2f(0.94, 0.34), 0.83, 0.03, fine) + lqWave(warp, vec2f(0.86, -0.51), 0.47, 0.032, fine) + lqWave(warp, vec2f(0.6, 0.8), 0.29, 0.028, fine) + lqWave(warp, vec2f(0.97, -0.24), 0.18, 0.024, fine) + lqWave(warp, vec2f(-0.35, 0.94), 0.37, 0.02, fine) + lqWave(warp, vec2f(0.71, 0.7), 0.11, 0.018, fine);
#if FLOW
  let X = dpdx(v.at); let Y = dpdy(v.at); let U = dpdx(uv); let W = dpdy(uv); let turn = sign(U.x * W.y - U.y * W.x); w *= rough * turn; s.normal = normalize(vec3f(0, 1, 0) - normalize(X * W.y - Y * U.y + vec3f(1e-7, 0, 0)) * w.x - normalize(Y * U.x - X * W.x + vec3f(0, 0, 1e-7)) * w.y);
#else
  w *= rough * 0.5; s.normal = normalize(vec3f(-w.x, 1.0, -w.y));
#endif
  var film = 0.0; var a = 0.5;
#if SCUM // it drifts in rags, in long threads between them, and gathers where the current rubs along the sides
  { let e = rub + 0.55 * vec2f(lqPatch(rub * vec2f(0.9, 1.7) + 5.0), lqPatch(rub * vec2f(0.9, 1.7) + 23.0)); a = lqPatch(e * vec2f(0.32, 1.9)) * 0.46 + lqPatch(e * vec2f(1.1, 4.6) + 9.0) * 0.3 + lqPatch(e * vec2f(4.3, 9.0) + 2.0) * 0.16 + lqPatch(e * 27.0) * 0.08;
#if FLOW
  a += 0.13 * smoothstep(0.34, 0.02, min(uv.y, m.across - uv.y));
#endif
  film = (smoothstep(0.64, 0.72, a) * 0.85 + smoothstep(0.03, 0.0, abs(a - 0.58)) * 0.28 * smoothstep(0.35, 0.75, lqPatch(e * 2.3 + 31.0))) * m.scum; }
#endif
  let back = 0.02 + 0.98 * pow5(1.0 - saturate(dot(s.normal, spot.view))); film = min(film, 0.92); s.albedo = mix(m.color * (1.0 - see), m.film * (0.7 + 0.6 * lqPatch(rub * 31.0)), film); s.rough = mix(mix(0.035, 0.24, smoothstep(0.015, 0.16, fine)), 0.7, film); s.normal = normalize(mix(s.normal, vec3f(0, 1, 0), film * 0.7));
  s.glow = m.hue * (0.35 + 0.6 * smoothstep(0.4, 0.75, a)) * (1.0 - see); s.alpha = max(1.0 - see * (1.0 - back) * (1.0 - film), 0.03);`, lit: /* wgsl */`
  color /= s.alpha; // it is laid over what lies behind it by so much, but its mirror is as bright as it is`,
}
const HOT: Omit<Hook, 'uniforms'> = {
  name: 'lava', defs: `#include patches
fn wave(p: vec2f, t: f32) -> f32 { return lvNoise(p * 1.35 + vec2f(t, t * 0.7)) + 0.55 * lvNoise(p * 2.9 - vec2f(t * 1.3, t * 0.4)) + 0.25 * lvNoise(p * 6.7 + vec2f(-t, t * 1.9)); }`, surface: /* wgsl */`
  let p = v.at.xz; let t = g.time * 0.16; let h = wave(p, t); s.normal = normalize(vec3f((h - wave(p + vec2f(0.07, 0), t)) / 0.07, 10.7, (h - wave(p + vec2f(0, 0.07), t)) / 0.07));
  let c = smoothstep(0.62, 1.15, h + 0.18 * sin(g.time * 0.8 + p.x * 0.7)); s.glow += mix(m.hue * 0.12, mix(m.hue * 2.2, vec3f(4.5, 2.6, 0.7), smoothstep(0.55, 1.0, c)), c); s.rough = mix(0.95, 0.35, c);`,
}
/** The moving surface of water and worse. Lit like everything else, so lamps glitter on it. across: it runs along u of its surface, in a channel of so many metres. */
export function liquid(kind: Liquid, across = 0): MeshStandardMaterial {
  const key = kind + across; let m = liquids.get(key); if (m) return m; const L = LIQUIDS[kind], hue = { value: new Color(L.glow) }, seen = L.clear > 0; m = new MeshStandardMaterial({ color: L.color, roughness: seen ? 0.04 : kind === 'lava' ? 0.85 : 1, metalness: 0, transparent: seen }); m.name = kind
  if (seen) hook(m, { ...WET, flags: { SCUM: L.scum > 0, ...(across ? { FLOW: '0.8' } : {}) }, uniforms: { hue, clear: { value: L.clear }, slope: { value: L.slope }, scum: { value: L.scum }, film: { value: new Color(L.film) }, across: { value: across } } }); else if (kind === 'lava') hook(m, { ...HOT, uniforms: { hue } }); liquids.set(key, m); return m
}
const views = new Map<string, MeshStandardMaterial>()
/** What one sees through a window at night, endlessly far away: a moonlit sky over a wood, icy mountains in driving snow, or a works yard with chimneys. */
export type View = 'wood' | 'snow' | 'yard' | 'sea'
const VIEWS: View[] = ['wood', 'snow', 'yard', 'sea'], WOOD = 0, SNOW = 1, YARD = 2, SEA = 3
const NIGHT = /* wgsl */`
  let d = normalize(v.at - g.eye); let a = atan2(d.x, d.z) * 6.0; let e = d.y / max(length(d.xz), 0.05); let cloud = lvNoise(vec2f(a * 0.7 + g.time * 0.02, e * 5.0)) * 0.6 + lvNoise(vec2f(a * 2.1 + g.time * 0.03, e * 13.0)) * 0.4;
  var c = mix(vec3f(0.05, 0.075, 0.115), vec3f(0.012, 0.02, 0.04), saturate(e * 1.4)) * (0.5 + 1.1 * cloud);
#if VIEW == ${SEA}
  if (e < 0.02) { let far = select(80.0, 1.0 / max(-e, 0.01), e < -0.002); let w = lvNoise(vec2f(a * 3.0 + g.time * 0.15, far * 0.9 + g.time * 0.5)); c = mix(vec3f(0.006, 0.013, 0.02), vec3f(0.05, 0.08, 0.11), pow(w, 4.0)) + vec3f(0.12, 0.15, 0.2) * step(0.86, w) * exp(-abs(a - 2.0) * 0.8); }
#elif VIEW == ${YARD}
  { let b = floor(a * 1.7); let h = 0.02 + 0.16 * lvHash(vec2f(b, 3.0)) + select(0.0, 0.42, lvHash(vec2f(b, 9.0)) > 0.72 && abs(fract(a * 1.7) - 0.5) < 0.13); c = mix(c, vec3f(0.006, 0.008, 0.011), smoothstep(h + 0.004, h - 0.004, e)); if (e < h && e > -0.05 && lvHash(floor(vec2f(a * 15.0, e * 60.0))) > 0.965) { c = vec3f(0.32, 0.19, 0.07); } }
#elif VIEW == ${SNOW} // a polar range: no trees grow where the ice stays
  for (var i = 0; i < 3; i++) { let k = f32(i); let x = a * (0.9 + k * 0.55) + k * 11.3; let r1 = 1.0 - abs(lvNoise(vec2f(x, k * 7.0)) * 2.0 - 1.0); let r2 = 1.0 - abs(lvNoise(vec2f(x * 3.3, k * 7.0 + 2.0)) * 2.0 - 1.0); let h = 0.2 - k * 0.09 + (0.24 - k * 0.07) * r1 * r1 + 0.05 * r2; let slope = smoothstep(0.35, 0.75, lvNoise(vec2f(x * 4.0 + e * 5.0, e * 9.0 + k))); c = mix(c, mix(vec3f(0.03, 0.045, 0.07), vec3f(0.012, 0.019, 0.031), k * 0.5) + vec3f(0.028, 0.042, 0.062) * slope * (1.0 - k * 0.25), smoothstep(h + 0.006, h - 0.006, e)); }
  for (var i = 0; i < 4; i++) { let k = f32(i); let z = 9.0 + k * 9.0; let p = vec2f(a * z * 0.28 + g.time * (1.6 - k * 0.2) + k * 3.0, e * z * 1.6 + g.time * 1.1); let id = floor(p); c += vec3f(0.2, 0.24, 0.3) * smoothstep(0.16, 0.02, length(fract(p) - 0.5 - (vec2f(lvHash(id), lvHash(id + 7.0)) - 0.5) * 0.6)) * step(0.45, lvHash(id + 3.0)); } c = mix(c, vec3f(0.06, 0.08, 0.11), 0.35);
#else
  for (var i = 0; i < 3; i++) { let k = f32(i); let x = a * (5.0 - k * 1.3) + k * 17.0; let f = abs(fract(x) - 0.5) * 2.0; let h = 0.13 - k * 0.07 + (0.05 + 0.2 * lvHash(vec2f(floor(x), k))) * (1.0 - f) * (0.75 + 0.25 * step(0.4, fract(e * (32.0 - k * 7.0) + f * 1.3))) * (1.0 + k * 0.25); c = mix(c, mix(vec3f(0.022, 0.034, 0.05), vec3f(0.003, 0.005, 0.007), k * 0.5), smoothstep(h + 0.006, h - 0.006, e)); }
#endif
  if (e > 0.0) {
    let p = vec2f(a * 7.0, e * 40.0); let id = floor(p); let h = lvHash(id); c += mix(vec3f(1, 0.85, 0.7), vec3f(0.7, 0.85, 1), lvHash(id + 5.0)) * smoothstep(0.14, 0.02, length(fract(p) - 0.5 - (vec2f(lvHash(id + 3.1), lvHash(id + 7.7)) - 0.5) * 0.6)) * step(0.86, h) * (h - 0.8) * 2.2 * smoothstep(0.62, 0.3, cloud) * smoothstep(0.25, 0.5, e);
#if VIEW == ${SNOW}
    let b = e - lvNoise(vec2f(a * 0.55 + g.time * 0.03, 3.0)) * 0.5 - 0.35; c += (vec3f(0.03, 0.26, 0.17) * exp(-max(b, 0.0) * 3.4) + vec3f(0.13, 0.04, 0.2) * smoothstep(0.1, 0.8, b) * exp(-max(b, 0.0) * 1.5)) * smoothstep(-0.07, 0.03, b) * (0.55 + 0.45 * lvNoise(vec2f(a * 5.0 + g.time * 0.12, 9.0))) * smoothstep(0.25, 0.6, lvNoise(vec2f(a * 0.3 + 4.0, g.time * 0.02)));
#endif
  }
  let b = wrap(a + 37.7, 18.85); let x = abs(b - 8.2);
#if VIEW == ${SNOW} // far off a radio mast with its red lamp
  let top = 0.62 - e; if (top > 0.0 && x < 0.008 + top * 0.05 && (x > top * 0.045 || fract(e * 22.0 + x * 9.0) < 0.16)) { c = vec3f(0.008, 0.011, 0.018); } c += vec3f(1, 0.1, 0.05) * exp(-(x * x + (e - 0.63) * (e - 0.63) * 36.0) * 900.0) * step(0.5, fract(g.time * 0.45));
#elif VIEW != ${SEA} // far off a house, and somebody still awake in it
  if (x < 0.26 && e < 0.15 + max(0.0, 0.26 - x) * 0.32) { c = vec3f(0.007, 0.01, 0.018); } if (abs(b - 8.28) < 0.03 && abs(e - 0.11) < 0.016 && min(abs(b - 8.28), abs(e - 0.112) * 1.6) > 0.004) { c = vec3f(0.95, 0.5, 0.16) * 0.55; }
#endif
#if LV_SKY
  c *= 1.6;
#endif
  s.glow = c * 1.5;`
export function nightView(kind: View, /** All there is above, and not what one sees through a window: no power cut puts it out. */ open = false): MeshStandardMaterial {
  const key = kind + open; let m = views.get(key); if (m) return m; m = new MeshStandardMaterial({ color: 0, roughness: 1 }); m.name = 'view'; views.set(key, m); return hook(m, { name: 'night view', flags: { VIEW: VIEWS.indexOf(kind), ...(open ? { LV_SKY: 1 } : {}) }, defs: '#include patches', surface: NIGHT })
}
let stars: MeshStandardMaterial | undefined
/** What one sees through a window in space: stars, a band of milky light and a far nebula, all endlessly far away. */
export function spaceView(): MeshStandardMaterial {
  if (stars) return stars; stars = new MeshStandardMaterial({ color: 0, roughness: 1 }); stars.name = 'space'; return hook(stars, { name: 'space view', defs: '#include patches', surface: /* wgsl */`
  let d = normalize(v.at - g.eye); let a = abs(d); let p = select(select(d.xy / d.z, d.xz / d.y, a.y > a.z), d.yz / d.x, a.x > a.y && a.x > a.z); let n = lvNoise(p * 2.1 + 3.0) * 0.55 + lvNoise(p * 5.3) * 0.3 + lvNoise(p * 13.0) * 0.15;
  var c = vec3f(0.004, 0.006, 0.014) + vec3f(0.1, 0.03, 0.17) * pow(n, 3.2) * 1.6 + vec3f(0.02, 0.09, 0.15) * pow(1.0 - n, 3.0);
  for (var i = 0; i < 3; i++) { let k = 34.0 * exp2(f32(i)); let id = floor(p * k); let h = lvHash(id + f32(i) * 17.0); let o = (vec2f(lvHash(id + 3.1), lvHash(id + 7.7)) - 0.5) * 0.6; c += mix(vec3f(1, 0.82, 0.62), vec3f(0.7, 0.85, 1), lvHash(id + 5.0)) * smoothstep(0.16, 0.0, length(fract(p * k) - 0.5 - o)) * step(0.8, h) * (h - 0.78) * 9.0; }
  s.glow = c * 1.7;` })
}
/** Average colours of the kits' own textures. */
const KIT: Record<string, string> = { 'village/brick': '#857868', 'village/cobble': '#7d7159', 'village/plaster': '#a89a78', 'village/brick_red': '#a9683c', 'village/roof_tiles': '#b04f30', 'city/concrete': '#6d6a66', 'city/brick': '#6b4a40', 'city/limestone': '#b9b190', 'city/marble': '#cbb592', 'city/slate': '#4a4c50', 'scifi/smooth': '#dedcd6' }
let surfaces: Surfaces | undefined
/** Those of a game. */
export const surfacesOf = (g: Game) => surfaces?.g === g ? surfaces : surfaces = new Surfaces(g)
/** How dark the sky is, 0 by day to 1 at night. */
export const darkness = (g: Game): number => { const now = (g as any).sky?.now?.dark; if (typeof now === 'number') return now; const s = g.render.sun.position; return clamp(1.4 - s.y / Math.max(1e-3, s.length()) * 5) }
