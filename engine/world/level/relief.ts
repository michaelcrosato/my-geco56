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

export const RELIEF_PARS = /* glsl */`
uniform vec4 uPlate; uniform vec4 uTex; uniform vec4 uPaint; uniform vec3 uKeep; uniform float uFine;
vec2 sfU = vec2( 0.0 ), sfV = vec2( 0.0 ), sfX, sfY, sfTilt = vec2( 0.0 ), sfEdge = vec2( 9.0 ); float sfK = 0.0, sfTurn = 1.0, sfSeam = 0.0, sfMask = 1.0, sfTone = 0.5, gSfFrost = 0.0, gSfRun = 0.0;
vec4 sfTex( sampler2D t ) { vec4 a = textureGrad( t, sfU, sfX, sfY ); return sfK > 0.004 ? mix( a, textureGrad( t, sfV, sfX, sfY ), sfK ) : a; }
`
/** Before the colour: which piece of the scan lies here. uv is the name of the place on the texture, deep the map that has the height in blue. */
export const reliefStart = (uv: string, deep: boolean) => /* glsl */`
{ sfU = ${uv}; sfX = dFdx( sfU ); sfY = dFdy( sfU );
#ifdef USE_FOG
  vec3 rfA = dFdx( vGWorld ), rfB = dFdy( vGWorld ), rfG = normalize( cross( rfA, rfB ) ); if ( dot( rfG, cameraPosition - vGWorld ) < 0.0 ) rfG = - rfG; float rfS = floor( dot( vGWorld.xz, rfG.xz ) * 1.7 + 0.37 ) * 7.9 + floor( rfG.x * 2.0 + rfG.z + 0.5 ) * 23.7;
  if ( uPlate.x > 0.0 ) { vec2 c = ( sfU - uTex.xy ) / uPlate.xy, id = floor( c ), f = c - id; id += rfS; float a = sfHash( id ), b = sfHash( id + 17.3 ), d = sfHash( id.yx + 5.1 ); sfTone = d;
    if ( uPlate.w > 0.0 ) sfU += floor( vec2( a, b ) * uPlate.w ) / uPlate.w; else { sfTurn = d < 0.5 ? - 1.0 : 1.0; sfU = vec2( sfU.x * sfTurn, sfU.y ) + vec2( a, b ); sfX.x *= sfTurn; sfY.x *= sfTurn; }
    sfEdge = min( f, 1.0 - f ) * uPlate.xy * uTex.w; sfTilt = ( vec2( a, b ) - 0.5 ) * 0.035; if ( uPlate.z > 0.0 ) { vec2 w = fwidth( c ) * uPlate.xy * uTex.w, s = smoothstep( uPlate.z * 0.5 + w, uPlate.z * 0.25 * vec2( 1.0 ), sfEdge ); sfSeam = max( s.x, s.y ) * min( 1.0, uPlate.z / max( w.x + w.y, 1e-4 ) ); vec2 r = smoothstep( vec2( uPlate.z * 1.4 + 0.004 ), vec2( uPlate.z * 0.5 ), sfEdge ); sfTilt += vec2( f.x < 0.5 ? - r.x : r.x, f.y < 0.5 ? - r.y : r.y ) * 0.45; } sfTilt.x *= sfTurn; }
  else if ( uPlate.y > 0.0 && uFine > 0.3 ) { vec2 q = sfU * uTex.w + rfS; float k = sfNoise( q * 0.42 ) * 7.0, i = floor( k ); vec2 u = sfU; sfU = u + vec2( sfHash( vec2( i, rfS ) ), sfHash( vec2( i + 3.0, rfS ) ) ); sfV = u + vec2( sfHash( vec2( i + 1.0, rfS ) ), sfHash( vec2( i + 4.0, rfS ) ) ); sfK = smoothstep( 0.36, 0.64, k - i ); }
  ${deep ? /* glsl */`if ( uTex.z > 0.0 && uFine > 0.8 ) { vec3 v = cameraPosition - vGWorld; float l = length( v ), k = uTex.z * smoothstep( 3.4, 1.6, l ), n = dot( v, rfG ) / l;
    if ( k > 0.0 && n > 0.12 ) { float j = sfX.x * sfY.y - sfY.x * sfX.y; if ( abs( j ) > 1e-12 ) { vec3 T = ( rfA * sfY.y - rfB * sfX.y ) / j, B = ( rfB * sfX.x - rfA * sfY.x ) / j; v /= l; vec2 run = - vec2( dot( v, T ) / dot( T, T ), dot( v, B ) / dot( B, B ) ) / n * k; float at = 0.0, was = 0.0, low = 0.0;
      for ( int i = 0; i < 6; i ++ ) { low = 1.0 - ( sfK > 0.5 ? textureGrad( roughnessMap, sfV + run * at, sfX, sfY ) : textureGrad( roughnessMap, sfU + run * at, sfX, sfY ) ).b; if ( low <= at ) break; was = at; at += 0.1667; } at = mix( was, at, 0.5 ); sfU += run * at; sfV += run * at; } } }` : ''}
#endif
}`
/** The colour, with paint told from what is under it. */
export const RELIEF_COLOR = /* glsl */`
{ vec4 t = sfTex( map ); float l = dot( t.rgb, vec3( 0.25, 0.65, 0.1 ) ), s = ( t.r - t.b ) / ( t.r + t.b + 0.02 ); if ( uPaint.y > 0.0 ) sfMask = smoothstep( uPaint.x, uPaint.y, l ) * ( 1.0 - smoothstep( uPaint.z, uPaint.w, s ) ); diffuseColor.rgb = t.rgb * mix( vec3( 1.0 ), diffuse, sfMask ); diffuseColor.a *= t.a; }`
export const RELIEF_TINT = /* glsl */`
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, sfMask );
#endif
diffuseColor.rgb *= ( 0.93 + 0.14 * sfTone ) * ( 1.0 - 0.85 * sfSeam );`
/** What bolts, joints and cold leave on it: uKeep is runs of rust, frost, and grime from hands and shoulders. */
export const RELIEF_AGE = /* glsl */`
#ifdef USE_FOG
  if ( uKeep.x > 0.0 && up < 0.5 ) { float x = sfEdge.x < 8.0 ? sfEdge.x : 0.2, thin = sfNoise( vec2( q.x * 46.0, q.y * 1.1 ) ) * 0.6 + sfNoise( vec2( q.x * 17.0, q.y * 0.5 + 9.0 ) ) * 0.4; gSfRun = uKeep.x * smoothstep( 0.52, 0.8, thin + 0.2 * smoothstep( 0.16, 0.02, x ) - 0.12 ) * ( 0.35 + 0.65 * smoothstep( 0.22, 0.03, x ) ) * smoothstep( 0.25, 0.7, sfNoise( q * 0.8 + 3.0 ) + 0.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.058, 0.026 ) * ( 0.6 + 0.8 * fine ), gSfRun * 0.75 ); }
  #if NUM_LIGHT_PROBE_GRIDS > 0
    if ( up < 0.5 && uKeep.z > 0.0 ) { float hh = vGWorld.y - gLvBox.w - lvStorey( vGWorld.y ) * gLvGrid.w, band = smoothstep( 0.34, 0.0, abs( hh - 0.98 ) ) * 0.7 + smoothstep( 0.42, 0.05, hh ), rub = smoothstep( 0.5, 0.78, sfNoise( vec2( q.x * 2.3, q.y * 26.0 ) ) * 0.55 + sfNoise( q * vec2( 1.1, 3.0 ) + 7.0 ) * 0.45 + 0.08 ); diffuseColor.rgb *= 1.0 - uKeep.z * band * rub * 0.55; }
    if ( uKeep.y > 0.0 ) { float hh = vGWorld.y - gLvBox.w - lvStorey( vGWorld.y ) * gLvGrid.w, tl = lvAt( vGWorld.xz + sfG.xz * 0.3, lvStorey( vGWorld.y ) ).a; tl = tl > 1.0 ? tl - 1.0 : gLvSet.w; float at = max( up > 0.5 ? 1.0 - smoothstep( 0.0, 1.3, side < 1.0 ? 1.0 - side : 0.0 ) : 0.0, max( smoothstep( 1.3, 0.0, tl - hh ), max( smoothstep( 1.0, 0.0, hh ), side ) ) ); at = max( at, smoothstep( 0.2, 0.0, min( sfEdge.x, sfEdge.y ) ) * 0.55 );
      float fr = sfNoise( q * 1.7 + 4.0 ) * 0.42 + sfNoise( q * 6.0 ) * 0.28 + sfNoise( q * 23.0 ) * 0.18 + sfNoise( q * 71.0 ) * 0.12; gSfFrost = smoothstep( 0.0, 0.2, fr - 1.0 + uKeep.y * ( 0.42 + 0.5 * at ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.52, 0.6, 0.66 ) * ( 0.62 + 0.62 * fr ), gSfFrost * 0.92 ); }
  #endif
#endif`
export const RELIEF_NORMAL = /* glsl */`
vec3 mapN = sfTex( normalMap ).xyz * 2.0 - 1.0;
#ifdef USE_PACKED_NORMALMAP
mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );
#endif
mapN.x *= sfTurn; mapN.xy = mapN.xy * normalScale * ( 1.0 - 0.75 * gSfFrost ) + sfTilt; normal = normalize( tbn * mapN );
#ifdef USE_FOG
  if ( gSfFrost > 0.0 ) { vec3 pX = dFdx( - vViewPosition ), pY = dFdy( - vViewPosition ), pA = cross( pY, nonPerturbedNormal ), pB = cross( nonPerturbedNormal, pX ); float pD = dot( pX, pA ); vec2 q = vGWorld.xz + vGWorld.yx * 1.31; float pn = sfNoise( q * 60.0 ) * 0.6 + sfNoise( q * 150.0 ) * 0.4; vec2 pH = vec2( dFdx( pn ), dFdy( pn ) ) * 0.004 * gSfFrost; normal = normalize( max( abs( pD ), 1e-9 ) * normal - sign( pD ) * ( pH.x * pA + pH.y * pB ) ); }
#endif`
