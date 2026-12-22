// The surfaces buildings are made of: library textures laid in metres over whole walls and floors, with dirt, damp and change of tone.
import { Color, MeshStandardMaterial, Vector2, Vector4 } from 'three'
import type { Game } from '../../game'
import { toColor, type Tint } from '../../core/math'

export interface Surf {
  /** Library material ('stone_blocks'), a kit's texture ('village/brick'), or nothing for plain paint. */ map?: string
  /** Metres one repeat covers. */ tile?: number
  tint?: Tint; /** Makes the whole surface lighter, 1 is as it is. */ light?: number; rough?: number; metal?: number; /** Strength of the relief. */ bump?: number
  glow?: Tint; power?: number
  /** Dirt that gathers low down and in corners, 0..1. */ grime?: number
  /** Large soft differences of tone, 0..1. */ tone?: number
  /** Puddles and damp on floors, 0..1. */ wet?: number
  /** Moss in the damp places, 0..1. */ moss?: number
  opacity?: number; both?: boolean; /** Holes where the map is empty. */ cut?: boolean
  /** Only the relief of the map, not its colours: smooth paint on plaster. */ plain?: boolean
  /** Laid on from three sides, for rock without a flat side. */ solid?: boolean
  /** Windows of a facade that light up at night: columns and rows in one repeat, the middle of the first one, and half their size as part of a cell. */ windows?: [number, number, number, number, number, number]
}
const EXTRA_PARS = /* glsl */`
uniform vec4 uSurf; uniform vec3 uDirt; uniform vec4 uWin; uniform vec2 uWinS;
float sfHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }
float sfNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( sfHash( i ), sfHash( i + vec2( 1, 0 ) ), f.x ), mix( sfHash( i + vec2( 0, 1 ) ), sfHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float gSfWet = 0.0;
`
// Each window has its own light, by the place of its facade in the world.
const WINDOWS = /* glsl */`#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( USE_MAP )
  if ( gLvMore.w > 0.02 ) { vec3 wnG = normalize( cross( dFdx( vGWorld ), dFdy( vGWorld ) ) ); vec2 wnQ = ( vMapUv - uWin.zw ) * uWin.xy + 0.5, wnC = floor( wnQ ), wnF = abs( wnQ - wnC - 0.5 ); float wnS = floor( dot( vGWorld.xz, abs( wnG.xz ) ) * 0.5 + 0.21 ), wnH = sfHash( wnC + wnS * 7.3 ), wnK = sfHash( wnC.yx + wnS * 3.1 + 11.0 );
    if ( abs( wnG.y ) < 0.5 && wnH < 0.3 ) totalEmissiveRadiance += mix( vec3( 1.0, 0.72, 0.4 ), vec3( 0.75, 0.88, 1.0 ), step( 0.8, wnK ) ) * ( 0.3 + 1.0 * fract( wnK * 7.7 ) ) * gLvMore.w * smoothstep( uWinS.x, uWinS.x * 0.9, wnF.x ) * smoothstep( uWinS.y, uWinS.y * 0.9, wnF.y ) * ( 0.55 + 0.9 * dot( diffuseColor.rgb, vec3( 0.5 ) ) ); }
#endif`
const TRI_COLOR = /* glsl */`vec3 trN = transformNormalByInverseViewMatrix( normalize( vNormal ), viewMatrix ), trP = vGWorld * triK.x, trW = pow( abs( trN ), vec3( 5.0 ) ); trW /= trW.x + trW.y + trW.z;
diffuseColor.rgb *= texture2D( triMap, trP.zy ).rgb * trW.x + texture2D( triMap, trP.xz ).rgb * trW.y + texture2D( triMap, trP.xy ).rgb * trW.z;`
const TRI_NORMAL = /* glsl */`{ vec2 a = ( texture2D( triNor, trP.zy ).xy * 2.0 - 1.0 ) * triK.y, b = ( texture2D( triNor, trP.xz ).xy * 2.0 - 1.0 ) * triK.y, c = ( texture2D( triNor, trP.xy ).xy * 2.0 - 1.0 ) * triK.y;
normal = normalize( ( viewMatrix * vec4( normalize( trN + vec3( 0.0, a.y, a.x ) * trW.x + vec3( b.x, 0.0, b.y ) * trW.y + vec3( c.x, c.y, 0.0 ) * trW.z ), 0.0 ) ).xyz ); }`
/** Makes (once) the three.js material of a surface. */
export class Surfaces {
  private made = new Map<string, MeshStandardMaterial>()
  constructor(readonly g: Game) {}
  get(s: Surf): MeshStandardMaterial {
    const key = JSON.stringify(s); let m = this.made.get(key); if (!m) this.made.set(key, m = this.build(s)); return m
  }
  private splits = new Map<string, [MeshStandardMaterial, Color | undefined]>()
  /** The same surface as a material that others share, and its tint apart, so that all colours of one kind are drawn together. */
  split(s: Surf): [MeshStandardMaterial, Color | undefined] {
    const key = JSON.stringify(s); let x = this.splits.get(key); if (x) return x; const { tint, light, ...rest } = s; this.splits.set(key, x = [this.get(rest), tint === undefined && light === undefined ? undefined : toColor(tint ?? '#ffffff', new Color()).multiplyScalar(light ?? 1)]); return x
  }
  /** Metres one repeat covers. */
  tile(s: Surf) { return s.tile ?? (s.map ? this.g.assets.meta('material', s.map)?.tile : undefined) ?? 2 }
  /** Its average colour, for light that bounces off it. */
  color(s: Surf): Color { const c = toColor(s.tint ?? '#ffffff', new Color()), avg = s.map && !s.plain ? this.g.assets.meta('material', s.map)?.avg ?? KIT[s.map] : undefined; if (avg) c.multiply(new Color(avg)); return c.multiplyScalar(s.light ?? 1) }
  has(s: Surf) { return !s.map || this.g.assets.has('material', s.map) || this.g.assets.has('texture', s.map) }
  private build(s: Surf): MeshStandardMaterial {
    const a = this.g.assets, m = new MeshStandardMaterial({ color: toColor(s.tint ?? '#ffffff', new Color()).multiplyScalar(s.light ?? 1), roughness: s.rough ?? 0.85, metalness: s.metal ?? 0 }), T = (n: string) => a.has('texture', n) ? a.texture(n) : null; m.name = s.map ?? 'paint'
    const tri = s.solid && s.map ? { triMap: { value: null as any }, triNor: { value: null as any }, triK: { value: new Vector2(1 / this.tile(s), 1) } } : null
    if (s.map) {
      const lib = a.meta('material', s.map), kit = !lib && a.has('texture', s.map); if (!lib && !kit) a.need('material', s.map, 'level style')
      const [c, n, r] = lib ? ['/color', '/normal', '/orm'] : ['', '_n', '_orm']; if (tri) { tri.triMap.value = T(s.map + c); tri.triNor.value = T(s.map + n); tri.triK.value.y = (lib?.bump ?? 1) * (s.bump ?? 1); m.roughness = s.rough ?? lib?.rough ?? 0.9 } else {
      if (!s.plain) m.map = T(s.map + c); m.normalMap = T(s.map + n); const orm = T(s.map + r), metal = s.metal ?? lib?.metal ?? 0
      if (orm) { m.roughnessMap = m.aoMap = orm; m.roughness = s.rough ?? 1; if (metal) { m.metalnessMap = orm } } m.metalness = metal; m.normalScale = new Vector2(1, 1).multiplyScalar((lib?.bump ?? 1) * (s.bump ?? 1)) }
    }
    if (s.glow !== undefined) { toColor(s.glow, m.emissive); m.emissiveIntensity = s.power ?? 2 }
    if (s.opacity !== undefined && s.opacity < 1) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false }
    if (s.both) m.side = 2
    if (s.cut) m.alphaTest = 0.5
    const win = s.windows; if (s.grime || s.tone || s.wet || s.moss || tri || win) {
      const u = { uSurf: { value: new Vector4(s.grime ?? 0, s.tone ?? 0, s.wet ?? 0, s.moss ?? 0) }, uDirt: { value: new Color('#3b3226') }, uWin: { value: new Vector4(...(win ?? [1, 1, 0, 0]).slice(0, 4)) }, uWinS: { value: new Vector2(win?.[4] ?? 0, win?.[5] ?? 0) } }, base = m.onBeforeCompile
      m.onBeforeCompile = function (this: any, sh: any, r: any) {
        base.call(this, sh, r); Object.assign(sh.uniforms, u)
        if (tri) { Object.assign(sh.uniforms, tri); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', TRI_COLOR + '\n#include <map_fragment>').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + TRI_NORMAL).replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform sampler2D triMap; uniform sampler2D triNor; uniform vec2 triK;') }
        if (win) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WINDOWS)
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + EXTRA_PARS)
          .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
#ifdef USE_FOG
  { vec3 sfG = normalize( cross( dFdx( vGWorld ), dFdy( vGWorld ) ) ); if ( ! gl_FrontFacing ) sfG = - sfG; float up = abs( sfG.y ); vec2 q = up > 0.5 ? vGWorld.xz : vec2( vGWorld.x + vGWorld.z, vGWorld.y );
    float big = sfNoise( q * 0.23 + 7.3 ) * 0.6 + sfNoise( q * 0.71 ) * 0.4, fine = sfNoise( q * 3.1 ), low = 0.0, side = 1.0;
    #if NUM_LIGHT_PROBE_GRIDS > 0
      float f = lvStorey( vGWorld.y ), h = vGWorld.y - gLvBox.w - f * gLvGrid.w; low = up > 0.5 ? 0.0 : 1.0 - smoothstep( 0.0, 1.3, h + ( big - 0.5 ) * 1.4 ); side = lvAt( vGWorld.xz + sfG.xz * 0.3, f ).r; side = 1.0 - smoothstep( 0.0, up > 0.5 ? 0.9 : 0.35, side + ( fine - 0.5 ) * 0.35 );
    #endif
    diffuseColor.rgb *= 1.0 + uSurf.y * ( big - 0.5 ) * 0.9;
    float dirt = uSurf.x * saturate( max( low, side * 0.8 ) * ( 0.55 + 0.6 * fine ) + max( big - 0.62, 0.0 ) * 1.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * uDirt * 2.2, dirt * 0.8 );
    if ( uSurf.w > 0.0 ) { float ms = uSurf.w * smoothstep( 0.42, 0.72, big * 0.7 + max( low, side ) * 0.45 + fine * 0.18 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.09, 0.135, 0.035 ) * ( 0.6 + 0.9 * fine ), ms * 0.8 ); }
    if ( uSurf.z > 0.0 && up > 0.5 ) gSfWet = uSurf.z * smoothstep( 0.5, 0.56, big * 0.86 + ( 1.0 - fine ) * 0.1 + side * 0.05 ); diffuseColor.rgb *= 1.0 - 0.45 * gSfWet; }
#endif`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.06, gSfWet );')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, nonPerturbedNormal, gSfWet * 0.94 ) );')
      }
      m.customProgramCacheKey = () => tri ? 'geco-rock' : win ? 'geco-facade' : 'geco-surface'
    }
    return m
  }
}
export type Liquid = 'water' | 'slime' | 'acid' | 'lava' | 'pit'
const LIQUIDS: Record<Liquid, { color: string; rough: number; opacity: number; wave: number; glow: string }> = {
  water: { color: '#16393c', rough: 0.04, opacity: 0.8, wave: 0.5, glow: '#000000' }, slime: { color: '#3c5a14', rough: 0.12, opacity: 0.94, wave: 0.35, glow: '#1a2c04' }, acid: { color: '#5c8a10', rough: 0.08, opacity: 0.92, wave: 0.5, glow: '#5fae10' }, lava: { color: '#1a0f0c', rough: 0.85, opacity: 1, wave: 0.3, glow: '#ff5a14' }, pit: { color: '#000000', rough: 1, opacity: 1, wave: 0, glow: '#000000' },
}
const liquids = new Map<Liquid, MeshStandardMaterial>()
/** The moving surface of water and worse. Lit like everything else, so lamps glitter on it. */
export function liquid(kind: Liquid): MeshStandardMaterial {
  let m = liquids.get(kind); if (m) return m; const L = LIQUIDS[kind], hot = kind === 'lava'; m = new MeshStandardMaterial({ color: L.color, roughness: L.rough, metalness: 0, transparent: L.opacity < 1, opacity: L.opacity }); m.name = kind; const base = m.onBeforeCompile, u = { uGlow: { value: new Color(L.glow) } }
  m.onBeforeCompile = function (this: any, sh: any, r: any) {
    base.call(this, sh, r); Object.assign(sh.uniforms, u)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform vec3 uGlow;\n' + EXTRA_PARS)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
#ifdef USE_FOG
  vec2 lqP = vGWorld.xz; float lqT = gTime * ${hot ? '0.16' : '0.55'}, lqE = 0.07;
  #define LQ( p ) ( sfNoise( ( p ) * 1.35 + vec2( lqT, lqT * 0.7 ) ) + 0.55 * sfNoise( ( p ) * 2.9 - vec2( lqT * 1.3, lqT * 0.4 ) ) + 0.25 * sfNoise( ( p ) * 6.7 + vec2( - lqT, lqT * 1.9 ) ) )
  float lqH = LQ( lqP ); vec3 lqN = normalize( vec3( ( lqH - LQ( lqP + vec2( lqE, 0.0 ) ) ) / lqE, ${(3.2 / Math.max(0.1, L.wave)).toFixed(2)}, ( lqH - LQ( lqP + vec2( 0.0, lqE ) ) ) / lqE ) ); normal = normalize( ( viewMatrix * vec4( lqN, 0.0 ) ).xyz );
#endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
#ifdef USE_FOG
  ${hot ? 'float lqC = smoothstep( 0.62, 1.15, lqH + 0.18 * sin( gTime * 0.8 + lqP.x * 0.7 ) ); totalEmissiveRadiance += mix( uGlow * 0.12, mix( uGlow * 2.2, vec3( 4.5, 2.6, 0.7 ), smoothstep( 0.55, 1.0, lqC ) ), lqC ); roughnessFactor = mix( 0.95, 0.35, lqC );' : 'totalEmissiveRadiance += uGlow * ( 0.35 + 0.5 * smoothstep( 0.7, 1.25, lqH ) );'}
#endif`)
  }
  m.customProgramCacheKey = () => `geco-liquid-${hot ? 'hot' : L.wave}`; liquids.set(kind, m); return m
}
let stars: MeshStandardMaterial | undefined
/** What one sees through a window in space: stars, a band of milky light and a far nebula, all endlessly far away. */
export function spaceView(): MeshStandardMaterial {
  if (stars) return stars; const m = stars = new MeshStandardMaterial({ color: 0, roughness: 1 }); m.name = 'space'; const base = m.onBeforeCompile
  m.onBeforeCompile = function (this: any, sh: any, r: any) {
    base.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + EXTRA_PARS)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
#ifdef USE_FOG
  { vec3 d = normalize( vGWorld - cameraPosition ), a = abs( d ); vec2 p = a.x > a.y && a.x > a.z ? d.yz / d.x : a.y > a.z ? d.xz / d.y : d.xy / d.z; vec3 sky = vec3( 0.004, 0.006, 0.014 );
    float n = sfNoise( p * 2.1 + 3.0 ) * 0.55 + sfNoise( p * 5.3 ) * 0.3 + sfNoise( p * 13.0 ) * 0.15; sky += vec3( 0.1, 0.03, 0.17 ) * pow( n, 3.2 ) * 1.6 + vec3( 0.02, 0.09, 0.15 ) * pow( 1.0 - n, 3.0 );
    for ( int i = 0; i < 3; i ++ ) { float k = 34.0 * exp2( float( i ) ); vec2 c = floor( p * k ), f = fract( p * k ) - 0.5; float h = sfHash( c + float( i ) * 17.0 ); vec2 o = ( vec2( sfHash( c + 3.1 ), sfHash( c + 7.7 ) ) - 0.5 ) * 0.6; sky += mix( vec3( 1.0, 0.82, 0.62 ), vec3( 0.7, 0.85, 1.0 ), sfHash( c + 5.0 ) ) * smoothstep( 0.16, 0.0, length( f - o ) ) * step( 0.8, h ) * ( h - 0.78 ) * 9.0; }
    totalEmissiveRadiance = sky * 1.7; }
#endif`)
  }
  m.customProgramCacheKey = () => 'geco-space'; return m
}
/** Average colours of the kits' own textures. */
const KIT: Record<string, string> = { 'village/brick': '#857868', 'village/cobble': '#7d7159', 'village/plaster': '#a89a78', 'village/brick_red': '#a9683c', 'village/roof_tiles': '#b04f30', 'city/concrete': '#6d6a66', 'city/brick': '#6b4a40', 'city/limestone': '#b9b190', 'city/marble': '#cbb592', 'city/slate': '#4a4c50', 'scifi/smooth': '#dedcd6' }
