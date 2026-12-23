// The surfaces buildings are made of: library textures laid in metres over whole walls and floors, with dirt, damp and change of tone.
import { Color, MeshStandardMaterial, ShaderChunk, Vector2, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import { toColor, type Tint } from '../../core/math'
import { LOOSE, RELIEF, RELIEF_AGE, RELIEF_COLOR, RELIEF_NORMAL, RELIEF_PARS, RELIEF_TINT, reliefStart } from './relief'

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
  /** Runs of rust below bolts and joints, 0..1. */ runs?: number; /** Frost that grows from edges and corners, 0..1. */ frost?: number; /** Dark marks where hands and shoulders pass, 0..1. */ hands?: number
  /** The night sky over a place outside, down to the horizon. */ view?: View
  opacity?: number; both?: boolean; /** Holes where the map is empty. */ cut?: boolean
  /** Only the relief of the map, not its colours: smooth paint on plaster. */ plain?: boolean
  /** Laid on from three sides, for rock without a flat side. */ solid?: boolean
  /** Windows of a facade that light up at night: columns and rows in one repeat, the middle of the first one, and half their size as part of a cell. */ windows?: [number, number, number, number, number, number]
}
const EXTRA_PARS = /* glsl */`
uniform vec4 uSurf; uniform vec4 uPeel; uniform float uRepaint; uniform vec3 uDirt; float gSfPeel = 0.0; uniform vec4 uWin; uniform vec2 uWinS;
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
  /** How much detail: 0 plain, 0.6 without depth, 1 all. */ readonly fine: { readonly value: number }
  constructor(readonly g: Game) { this.fine = { get value() { return { low: 0, medium: 0.6 }[g.render.quality.name] ?? 1 } } }
  get(s: Surf): MeshStandardMaterial {
    const key = JSON.stringify(s); let m = this.made.get(key); if (!m) this.made.set(key, m = this.build(s)); return m
  }
  private splits = new Map<string, [MeshStandardMaterial, Color | undefined]>()
  /** The same surface as a material that others share, and its tint apart, so that all colours of one kind are drawn together. */
  split(s: Surf): [MeshStandardMaterial, Color | undefined] {
    const key = JSON.stringify(s); let x = this.splits.get(key); if (x) return x; const { tint, light, tile, ...bare } = s, rest = s.plate || s.solid || s.windows ? { ...bare, tile } : bare; /* how large the picture lies is up to the shape, unless it is cut into sheets */ this.splits.set(key, x = [this.get(rest), tint === undefined && light === undefined ? undefined : toColor(tint ?? '#ffffff', new Color()).multiplyScalar(light ?? 1)]); return x
  }
  /** Metres one repeat covers. */
  tile(s: Surf) { return s.tile ?? (s.map ? this.g.assets.meta('material', s.map)?.tile : undefined) ?? 2 }
  /** Its average colour, for light that bounces off it. */
  color(s: Surf): Color { const c = toColor(s.tint ?? '#ffffff', new Color()), avg = s.map && !s.plain ? this.g.assets.meta('material', s.map)?.avg ?? KIT[s.map] : undefined; if (avg) c.multiply(new Color(avg)); return c.multiplyScalar(s.light ?? 1) }
  has(s: Surf) { return !s.map || this.g.assets.has('material', s.map) || this.g.assets.has('texture', s.map) }
  private build(s: Surf): MeshStandardMaterial {
    if (s.view) return nightView(s.view, true)
    const a = this.g.assets, m = new MeshStandardMaterial({ color: toColor(s.tint ?? '#ffffff', new Color()).multiplyScalar(s.light ?? 1), roughness: s.rough ?? 0.85, metalness: s.metal ?? 0 }), T = (n: string) => a.has('texture', n) ? a.texture(n) : null; m.name = s.map ?? 'paint'
    const tri = s.solid && s.map ? { triMap: { value: null as any }, triNor: { value: null as any }, triK: { value: new Vector2(1 / this.tile(s), 1) } } : null
    if (s.map) {
      const lib = a.meta('material', s.map), kit = !lib && a.has('texture', s.map); if (!lib && !kit) a.need('material', s.map, 'level style')
      const [c, n, r] = lib ? ['/color', '/normal', '/orm'] : ['', '_n', '_orm']; if (tri) { tri.triMap.value = T(s.map + c); tri.triNor.value = T(s.map + n); tri.triK.value.y = (lib?.bump ?? 1) * (s.bump ?? 1); m.roughness = s.rough ?? lib?.rough ?? 0.9 } else {
      if (!s.plain) m.map = T(s.map + c); m.normalMap = T(s.map + n); const orm = T(s.map + r), metal = s.metal ?? lib?.metal ?? 0
      if (orm) { m.roughnessMap = m.aoMap = orm; m.roughness = s.rough ?? 1; if (metal) { m.metalnessMap = orm } } m.metalness = metal; m.normalScale = new Vector2(1, 1).multiplyScalar((lib?.bump ?? 1) * (s.bump ?? 1) * (RELIEF[s.map]?.bump ?? 1)) }
    }
    if (s.glow !== undefined) { toColor(s.glow, m.emissive); m.emissiveIntensity = s.power ?? 2 }
    if (s.opacity !== undefined && s.opacity < 1) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false }
    if (s.both) m.side = 2
    if (s.cut) m.alphaTest = 0.5
    const win = s.windows; const near = !tri && !win && !s.cut && s.map && (RELIEF[s.map] || s.plate || s.runs || s.frost || s.hands) && m.normalMap ? RELIEF[s.map] ?? {} : undefined; if (s.grime || s.tone || s.wet || s.moss || s.peel || s.repaint || tri || win || near) { const un = toColor(s.under ?? '#a39a88', new Color())
      const k = this.tile(s), n = near?.tiles, own = near && { uPlate: { value: n ? new Vector4(1 / n, 1 / n, 0, near.again ?? n) : s.plate ? new Vector4(s.plate[0] / k, s.plate[1] / k, s.plate[2] ?? 0, 0) : new Vector4(0, LOOSE.test(s.map!) ? 1 : 0, 0, 0) }, uTex: { value: new Vector4(near.from?.[0] ?? 0, near.from?.[1] ?? 0, m.roughnessMap ? near.deep ?? 0 : 0, k) }, uPaint: { value: new Vector4(...(near.paint ?? [0, 0, 0, 0])) }, uKeep: { value: new Vector3(s.runs ?? 0, s.frost ?? 0, s.hands ?? 0) }, uFine: this.fine }
      const u = { ...own, uRepaint: { value: s.repaint ? 1 : 0 }, uPeel: { value: new Vector4(un.r, un.g, un.b, s.peel ?? 0) }, uSurf: { value: new Vector4(s.grime ?? 0, s.tone ?? 0, s.wet ?? 0, s.moss ?? 0) }, uDirt: { value: new Color('#3b3226') }, uWin: { value: new Vector4(...(win ?? [1, 1, 0, 0]).slice(0, 4)) }, uWinS: { value: new Vector2(win?.[4] ?? 0, win?.[5] ?? 0) } }, base = m.onBeforeCompile
      m.onBeforeCompile = function (this: any, sh: any, r: any) {
        base.call(this, sh, r); Object.assign(sh.uniforms, u)
        if (tri) { Object.assign(sh.uniforms, tri); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', TRI_COLOR + '\n#include <map_fragment>').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + TRI_NORMAL).replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform sampler2D triMap; uniform sampler2D triNor; uniform vec2 triK;') }
        if (near) { const swap = (a: string, b: string) => { sh.fragmentShader = sh.fragmentShader.replace(a, () => b) }; swap('#include <map_fragment>', reliefStart(m.map ? 'vMapUv' : 'vNormalMapUv', !!m.roughnessMap && !m.metalnessMap) + (m.map ? RELIEF_COLOR : '') + '\n#undef USE_MAP\n#include <map_fragment>'); swap('#include <color_fragment>', RELIEF_TINT)
          swap('#include <normal_fragment_maps>', RELIEF_NORMAL + '\n#include <sf_normal>'); if (m.roughnessMap) { swap('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness; vec4 sfOrm = sfTex( roughnessMap ); roughnessFactor *= sfOrm.g; roughnessFactor = mix( mix( roughnessFactor, 0.95, max( sfSeam, gSfRun * 0.8 ) ), 0.42, gSfFrost );\n#include <sf_rough>'); if (m.metalnessMap) swap('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * sfOrm.b * ( 1.0 - gSfRun ) * ( 1.0 - gSfFrost );'); swap('#include <aomap_fragment>', ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'sfTex( aoMap )')) } }
        if (win) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WINDOWS)
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + EXTRA_PARS + (near ? RELIEF_PARS : ''))
          .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
{ float rpG = uRepaint * max( smoothstep( -0.01, 0.05, diffuseColor.g - diffuseColor.r ),
#ifdef USE_FOG
    0.9 - 0.55 * smoothstep( 0.64, 0.86, sfNoise( vec2( vGWorld.x + vGWorld.z, vGWorld.y ) * 1.3 + 3.0 ) ) // most of its paint holds
#else
    0.0
#endif
  ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62 + 1.5 * dot( diffuseColor.rgb, vec3( 0.2, 0.6, 0.2 ) ) ) * 0.8 * diffuse, rpG ); }
#ifdef USE_FOG
  { vec3 sfG = normalize( cross( dFdx( vGWorld ), dFdy( vGWorld ) ) ); if ( ! gl_FrontFacing ) sfG = - sfG; float up = abs( sfG.y ); vec2 q = up > 0.5 ? vGWorld.xz : max( abs( sfG.x ), abs( sfG.z ) ) > 0.98 ? vec2( dot( vGWorld.xz, vec2( sfG.z, - sfG.x ) ) + floor( dot( vGWorld.xz, sfG.xz ) * 0.83 + 0.37 ) * 7.9 + floor( sfG.x * 2.0 + sfG.z + 0.5 ) * 23.7, vGWorld.y ) : vec2( vGWorld.x + vGWorld.z, vGWorld.y ); // no two walls alike
    float big = sfNoise( q * 0.23 + 7.3 ) * 0.6 + sfNoise( q * 0.71 ) * 0.4, fine = sfNoise( q * 3.1 ), low = 0.0, side = 1.0, worn = up > 0.5 ? 0.4 : 0.75;
    #if NUM_LIGHT_PROBE_GRIDS > 0
      float f = lvStorey( vGWorld.y ), h = vGWorld.y - gLvBox.w - f * gLvGrid.w; low = up > 0.5 ? 0.0 : 1.0 - smoothstep( 0.0, 1.3, h + ( big - 0.5 ) * 1.4 ); side = lvAt( vGWorld.xz + sfG.xz * 0.3, f ).r; side = 1.0 - smoothstep( 0.0, up > 0.5 ? 0.9 : 0.35, side + ( fine - 0.5 ) * 0.35 );
      if ( uPeel.w > 0.0 ) { // paint goes where water, hands and years get at it: some stretches of the ceiling line and the foot, one corner, the edges of doors
        vec4 sfM = lvAt( vGWorld.xz + sfG.xz * 0.7, f ); float tall = lvAt( vGWorld.xz + sfG.xz * 0.3, f ).a; tall = tall > 1.0 ? tall - 1.0 : gLvSet.w; float at = q.x / 2.3;
        #define SF_SOME( seed, few ) smoothstep( few, few + 0.12, sfNoise( vec2( at, seed ) ) )
        worn = up > 0.5 ? ( 1.0 - smoothstep( 0.1, 0.9, lvAt( vGWorld.xz, f ).r ) ) * smoothstep( 0.5, 0.62, sfNoise( q * 0.45 + 5.0 ) ) : max( max( ( 1.0 - smoothstep( 0.1, 1.0, tall - h ) ) * SF_SOME( 3.0, 0.5 ), ( 1.0 - smoothstep( 0.0, 0.6, h ) ) * SF_SOME( 19.0, 0.52 ) ), max( ( 1.0 - smoothstep( 0.1, 0.66, sfM.r ) ) * SF_SOME( 41.0, 0.56 ), smoothstep( - 0.13, - 0.04, lvAt( vGWorld.xz - sfG.xz * 0.15, f ).r ) * 0.75 ) ); }
    #endif
    diffuseColor.rgb *= 1.0 + uSurf.y * ( big - 0.5 ) * 0.9;
    float dirt = uSurf.x * saturate( max( low, side * 0.8 ) * ( 0.55 + 0.6 * fine ) + max( big - 0.62, 0.0 ) * 1.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * uDirt * 2.2, dirt * 0.8 );
    if ( uSurf.w > 0.0 ) { float ms = uSurf.w * smoothstep( 0.42, 0.72, big * 0.7 + max( low, side ) * 0.45 + fine * 0.18 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.09, 0.135, 0.035 ) * ( 0.6 + 0.9 * fine ), ms * 0.8 ); }
    if ( uPeel.w > 0.0 ) { vec2 pq = q + ( vec2( sfNoise( q * 9.0 ), sfNoise( q * 9.0 + 31.0 ) ) - 0.5 ) * 0.09; float pn = sfNoise( pq * 1.9 + 13.0 ) * 0.5 + sfNoise( pq * 5.3 ) * 0.3 + sfNoise( pq * 15.0 ) * 0.14 + sfNoise( pq * 40.0 ) * 0.06, pt = 1.0 - uPeel.w * ( 0.14 + 0.72 * worn ), pw = 0.028 + fwidth( pn ); gSfPeel = smoothstep( pt - pw, pt + pw, pn );
      vec3 un = uPeel.rgb * ( 0.7 + 0.35 * fine + 0.2 * sfNoise( q * 24.0 ) ); un = mix( diffuseColor.rgb * 0.66, un, 0.45 ) * ( 1.0 - 0.18 * smoothstep( pt + 0.06, pt, pn ) ); diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.1 * worn ), un, gSfPeel * 0.9 ); }
    if ( uSurf.z > 0.0 && up > 0.5 ) gSfWet = uSurf.z * smoothstep( 0.5, 0.56, big * 0.86 + ( 1.0 - fine ) * 0.1 + side * 0.05 ); diffuseColor.rgb *= 1.0 - 0.45 * gSfWet; ${near ? RELIEF_AGE + '\n' : ''}}
#endif`)
          .replace(near && m.roughnessMap ? '#include <sf_rough>' : '#include <roughnessmap_fragment>', (near && m.roughnessMap ? '' : '#include <roughnessmap_fragment>') + '\nroughnessFactor = mix( mix( roughnessFactor, 0.95, gSfPeel ), 0.06, gSfWet );')
          .replace(near ? '#include <sf_normal>' : '#include <normal_fragment_maps>', (near ? '' : '#include <normal_fragment_maps>') + '\nnormal = normalize( mix( normal, nonPerturbedNormal, gSfWet * 0.94 ) );\n#ifdef USE_FOG\n if ( uPeel.w > 0.0 ) { vec3 pX = dFdx( - vViewPosition ), pY = dFdy( - vViewPosition ), pA = cross( pY, nonPerturbedNormal ), pB = cross( nonPerturbedNormal, pX ); float pD = dot( pX, pA ); vec2 pH = vec2( dFdx( gSfPeel ), dFdy( gSfPeel ) ) * - 0.0035; vec3 pG = sign( pD ) * ( pH.x * pA + pH.y * pB ); normal = normalize( max( abs( pD ), 1e-9 ) * normal - pG ); }\n#endif')
      }
      m.customProgramCacheKey = () => tri ? 'geco-rock' : win ? 'geco-facade' : near ? `geco-relief-${m.map ? 1 : 0}${m.roughnessMap ? 1 : 0}${m.metalnessMap ? 1 : 0}` : 'geco-surface'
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
const views = new Map<string, MeshStandardMaterial>()
/** What one sees through a window at night, endlessly far away: a moonlit sky over a wood, icy mountains in driving snow, or a works yard with chimneys. */
export type View = 'wood' | 'snow' | 'yard' | 'sea'
export function nightView(kind: View, open = false): MeshStandardMaterial {
  const key = kind + open; let m = views.get(key); if (m) return m; m = new MeshStandardMaterial({ color: 0, roughness: 1 }); m.name = 'view'; const base = m.onBeforeCompile
  m.onBeforeCompile = function (this: any, sh: any, r: any) {
    base.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + EXTRA_PARS)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
#ifdef USE_FOG
  { vec3 d = normalize( vGWorld - cameraPosition ); float a = atan( d.x, d.z ) * 6.0, e = d.y / max( length( d.xz ), 0.05 ); float cl = sfNoise( vec2( a * 0.7 + gTime * 0.02, e * 5.0 ) ) * 0.6 + sfNoise( vec2( a * 2.1 + gTime * 0.03, e * 13.0 ) ) * 0.4;
    vec3 c = mix( vec3( 0.05, 0.075, 0.115 ), vec3( 0.012, 0.02, 0.04 ), saturate( e * 1.4 ) ) * ( 0.5 + 1.1 * cl );
    ${kind === 'sea' ? 'if ( e < 0.02 ) { float sw = e < -0.002 ? 1.0 / max( - e, 0.01 ) : 80.0; float wv = sfNoise( vec2( a * 3.0 + gTime * 0.15, sw * 0.9 + gTime * 0.5 ) ); c = mix( vec3( 0.006, 0.013, 0.02 ), vec3( 0.05, 0.08, 0.11 ), pow( wv, 4.0 ) ) + vec3( 0.12, 0.15, 0.2 ) * step( 0.86, wv ) * exp( - abs( a - 2.0 ) * 0.8 ); }' : kind === 'yard' ? 'float b = floor( a * 1.7 ), hh = 0.02 + 0.16 * sfHash( vec2( b, 3.0 ) ) + ( sfHash( vec2( b, 9.0 ) ) > 0.72 && abs( fract( a * 1.7 ) - 0.5 ) < 0.13 ? 0.42 : 0.0 ); c = mix( c, vec3( 0.006, 0.008, 0.011 ), smoothstep( hh + 0.004, hh - 0.004, e ) ); if ( e < hh && e > -0.05 && sfHash( floor( vec2( a * 15.0, e * 60.0 ) ) ) > 0.965 ) c = vec3( 0.32, 0.19, 0.07 );' : kind === 'snow' ? 'for ( int i = 0; i < 3; i ++ ) { float k = float( i ), x = a * ( 0.9 + k * 0.55 ) + k * 11.3, r1 = 1.0 - abs( sfNoise( vec2( x, k * 7.0 ) ) * 2.0 - 1.0 ), r2 = 1.0 - abs( sfNoise( vec2( x * 3.3, k * 7.0 + 2.0 ) ) * 2.0 - 1.0 ), hh = 0.2 - k * 0.09 + ( 0.24 - k * 0.07 ) * r1 * r1 + 0.05 * r2; float face = smoothstep( 0.35, 0.75, sfNoise( vec2( x * 4.0 + e * 5.0, e * 9.0 + k ) ) ); c = mix( c, mix( vec3( 0.03, 0.045, 0.07 ), vec3( 0.012, 0.019, 0.031 ), k * 0.5 ) + vec3( 0.028, 0.042, 0.062 ) * face * ( 1.0 - k * 0.25 ), smoothstep( hh + 0.006, hh - 0.006, e ) ); }' /* a polar range: no trees grow where the ice stays */ : `for ( int i = 0; i < 3; i ++ ) { float k = float( i ), s = 5.0 - k * 1.3, x = a * s + k * 17.0, f = abs( fract( x ) - 0.5 ) * 2.0, t = sfHash( vec2( floor( x ), k ) ), hh = 0.13 - k * 0.07 + ( 0.05 + 0.2 * t ) * ( 1.0 - f ) * ( 0.75 + 0.25 * step( 0.4, fract( e * ( 32.0 - k * 7.0 ) + f * 1.3 ) ) ) * ( 1.0 + k * 0.25 ); c = mix( c, mix( vec3( 0.022, 0.034, 0.05 ), vec3( 0.003, 0.005, 0.007 ), k * 0.5 ), smoothstep( hh + 0.006, hh - 0.006, e ) ); }`}
    ${kind === 'snow' ? 'for ( int i = 0; i < 4; i ++ ) { float k = float( i ), z = 9.0 + k * 9.0; vec2 p = vec2( a * z * 0.28 + gTime * ( 1.6 - k * 0.2 ) + k * 3.0, e * z * 1.6 + gTime * 1.1 ), i2 = floor( p ), f = fract( p ) - 0.5; c += vec3( 0.2, 0.24, 0.3 ) * smoothstep( 0.16, 0.02, length( f - ( vec2( sfHash( i2 ), sfHash( i2 + 7.0 ) ) - 0.5 ) * 0.6 ) ) * step( 0.45, sfHash( i2 + 3.0 ) ); } c = mix( c, vec3( 0.06, 0.08, 0.11 ), 0.35 );' : ''}
    if ( e > 0.0 ) { vec2 st = vec2( a * 7.0, e * 40.0 ), sc = floor( st ), sf = fract( st ) - 0.5; float sh = sfHash( sc ); c += mix( vec3( 1.0, 0.85, 0.7 ), vec3( 0.7, 0.85, 1.0 ), sfHash( sc + 5.0 ) ) * smoothstep( 0.14, 0.02, length( sf - ( vec2( sfHash( sc + 3.1 ), sfHash( sc + 7.7 ) ) - 0.5 ) * 0.6 ) ) * step( 0.86, sh ) * ( sh - 0.8 ) * 2.2 * smoothstep( 0.62, 0.3, cl ) * smoothstep( 0.25, 0.5, e );
      ${kind === 'snow' ? 'float aw = sfNoise( vec2( a * 0.55 + gTime * 0.03, 3.0 ) ) * 0.5 + 0.35, ab = e - aw, af = 0.55 + 0.45 * sfNoise( vec2( a * 5.0 + gTime * 0.12, 9.0 ) ); c += ( vec3( 0.03, 0.26, 0.17 ) * exp( - max( ab, 0.0 ) * 3.4 ) + vec3( 0.13, 0.04, 0.2 ) * smoothstep( 0.1, 0.8, ab ) * exp( - max( ab, 0.0 ) * 1.5 ) ) * smoothstep( - 0.07, 0.03, ab ) * af * smoothstep( 0.25, 0.6, sfNoise( vec2( a * 0.3 + 4.0, gTime * 0.02 ) ) );' : ''} }
    { float ba = mod( a + 37.7, 18.85 ), bx = abs( ba - 8.2 ); ${kind === 'sea' ? '' : kind === 'snow' ? 'float mt = 0.62 - e; if ( mt > 0.0 && bx < 0.008 + mt * 0.05 && ( bx > mt * 0.045 || fract( e * 22.0 + bx * 9.0 ) < 0.16 ) ) c = vec3( 0.008, 0.011, 0.018 ); c += vec3( 1.0, 0.1, 0.05 ) * exp( - ( bx * bx + ( e - 0.63 ) * ( e - 0.63 ) * 36.0 ) * 900.0 ) * step( 0.5, fract( gTime * 0.45 ) );' /* far off a radio mast with its red lamp */ : 'float bt = 0.15 + max( 0.0, 0.26 - bx ) * 0.32; if ( bx < 0.26 && e < bt ) c = vec3( 0.007, 0.01, 0.018 ); if ( abs( ba - 8.28 ) < 0.03 && abs( e - 0.11 ) < 0.016 && min( abs( ba - 8.28 ), abs( e - 0.112 ) * 1.6 ) > 0.004 ) c = vec3( 0.95, 0.5, 0.16 ) * 0.55;'} } // far off a house, and somebody still awake in it
    ${open ? `c *= 1.6;
    #if NUM_LIGHT_PROBE_GRIDS > 0
      c /= max( gLvWear.z, 0.05 ); // a sky does not go out with the lamps
    #endif` : ''}
    totalEmissiveRadiance = c * 1.5; }
#endif`)
  }
  m.customProgramCacheKey = () => 'geco-view-' + key; views.set(key, m); return m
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
