// The shaders of the sky. Directions are in world space, distances inside clouds in kilometres.

/** Values shared by everything that needs the colour of the sky. */
export const SKY_PARS = /* glsl */`
uniform vec3 uZen, uMidA, uMidS, uHorA, uHorS, uGlow, uLight, uLit, uLitA, uHi, uLo, uGround;
uniform vec3 uSun, uKey; // where the sun stands, also below the horizon, and where the light comes from: the sun or the moon
uniform vec4 uAir;      // glow strength, cloud amount, haze over clouds, night
uniform sampler2D tCloudA, tCloudB; uniform vec4 uDriftA, uDriftB; uniform float uFade;
uniform vec4 uMode;     // how far into space, how far into a picture, how much studio, turn of the picture
uniform samplerCube tSpace; uniform sampler2D tPicture, tBackdrop; uniform vec4 uPicture; // how the light in the picture and in its backdrop is packed
`
/** Colour of the clear air in a direction: three painted colours on the sun's side, three away from it, and glow around the sun. */
export const SKY_GLSL = /* glsl */`
vec2 pictureUv( vec3 d ) { return vec2( fract( ( atan( d.z, d.x ) + uMode.w ) * 0.15915494 + 0.5 ), 0.5 - asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 ); }
vec3 unpack( vec3 c, vec2 k ) { float w = min( c.r, min( c.g, c.b ) ); return k.x < 0.0 ? c * ( 1.0 - k.x * w * w ) : ( exp2( c * k.x ) - 1.0 ) * k.y; } // below 0: a plain picture, whose whites are lifted
vec3 skyPicture( vec3 d, float lod ) { return unpack( textureLod( tPicture, pictureUv( d ), lod ).rgb, uPicture.xy ); }
vec3 skyAir( vec3 d ) {
  float y = max( d.y, 0.0 ); vec2 a = d.xz / max( length( d.xz ), 1e-4 ), b = uSun.xz / max( length( uSun.xz ), 1e-4 );
  float side = 0.5 + 0.5 * dot( a, b ); side = mix( side * side * ( 1.5 - 0.5 * side ), 0.35, smoothstep( 0.25, 1.0, y ) );
  vec3 hor = mix( uHorA, uHorS, side ), mid = mix( uMidA, uMidS, side );
  float kh = exp( -y * 11.0 ), km = exp( -y * 2.9 ) ;
  vec3 c = uZen + ( mid - uZen ) * km + ( hor - mid ) * kh; return uMode.y > 0.0 ? mix( c, skyPicture( d, 4.0 ), uMode.y ) : c;
}
vec3 skyGlow( vec3 d, float sharp ) {
  float c = dot( d, uKey ), k = max( c, 0.0 ), low = exp( -max( d.y, 0.0 ) * 3.0 );
  float wide = pow( k, 6.0 ) * 0.16 + pow( k, 28.0 ) * 0.34, near = pow( k, 220.0 ) * 0.9 + pow( k, 1800.0 ) * 2.4;
  return uGlow * uAir.x * ( wide * ( 0.55 + 0.45 * low ) + near * sharp ) * mix( smoothstep( -0.16, 0.02, d.y ), 1.0, uMode.x );
}
`
/** The clouds live in a round picture: straight up in the middle, the horizon at the rim, with more room near the horizon. */
export const CLOUD_MAP_GLSL = /* glsl */`
vec2 cloudUv( vec3 d ) { float l = max( length( d.xz ), 1e-5 ), t = min( atan( l, max( d.y, 0.0 ) ) * 0.636619772, 1.0 ); return 0.5 + d.xz / l * ( 0.49 * t * ( 0.62 + 0.38 * t * t ) ); }
vec3 cloudDir( vec2 uv ) { vec2 q = ( uv - 0.5 ) / 0.49; float r = length( q ), t = min( r, 1.0 ); for ( int i = 0; i < 4; i ++ ) t -= ( t * ( 0.62 + 0.38 * t * t ) - r ) / ( 0.62 + 1.14 * t * t ); float a = t * 1.570796327; return vec3( q / max( r, 1e-5 ) * sin( a ), cos( a ) ).xzy; }
`
/** Clouds as they are drawn: the picture holds light from the sun, light from the sky, distance and cover, so their colours stay free. */
export const CLOUDS_GLSL = CLOUD_MAP_GLSL + /* glsl */`
vec4 cloudAt( sampler2D t, vec4 drift, vec3 d, float lod ) {
  // Clouds slide over the land with the wind, on a plane two kilometres up, and the whole sky turns a little.
  vec3 q = vec3( d.x * drift.z - d.z * drift.w, d.y, d.x * drift.w + d.z * drift.z ); q.xz += drift.xy * max( q.y, 0.0 ); return textureLod( t, cloudUv( normalize( q ) ), lod );
}
vec4 cloudsAt( vec3 d, float lod ) { if ( uFade <= 0.0 ) return cloudAt( tCloudA, uDriftA, d, lod ); if ( uFade >= 1.0 ) return cloudAt( tCloudB, uDriftB, d, lod ); return mix( cloudAt( tCloudA, uDriftA, d, lod ), cloudAt( tCloudB, uDriftB, d, lod ), uFade ); }
vec3 paintClouds( vec4 c, vec3 d, vec3 air ) {
  float side = 0.5 + 0.5 * dot( d, uKey ); vec3 lit = mix( uLitA, uLit, smoothstep( 0.25, 0.95, side ) );
  vec3 col = lit * c.r + uLo * ( c.a - c.g ) + uHi * c.g;
  float far = 1.0 - exp( -c.b / max( c.a, 1e-3 ) * uAir.z ) * smoothstep( -0.004, 0.06, d.y ); return mix( col, air * c.a, far ); // everything dissolves in haze at the horizon
}
`
const HASH = /* glsl */`
uvec3 pcg( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 hash3( ivec3 p, int m ) { return vec3( pcg( uvec3( ( p % m + m ) % m ) + 7u ) ) * ( 1.0 / 4294967295.0 ); }
`
/** Fills one slice of a tiling block of noise: billows on waves, then billows at three sizes. */
export const NOISE_FRAG = /* glsl */`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform float uZ; uniform int uOne; // 1: a loop bound the compiler cannot see, which keeps it from unrolling everything
${HASH}
float cells( vec3 p, int m ) { p *= float( m ); ivec3 i = ivec3( floor( p ) ); vec3 f = p - vec3( i ); float d = 1.0;
  for ( int x = -uOne; x <= uOne; x ++ ) for ( int y = -uOne; y <= uOne; y ++ ) for ( int z = -uOne; z <= uOne; z ++ ) { ivec3 g = ivec3( x, y, z ); vec3 r = vec3( g ) + hash3( i + g, m ) - f; d = min( d, dot( r, r ) ); } return 1.0 - sqrt( d ); }
float waves( vec3 p, int m ) { p *= float( m ); ivec3 i = ivec3( floor( p ) ); vec3 f = p - vec3( i ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  #define G( a ) dot( hash3( i + ivec3 a, m ) * 2.0 - 1.0, f - vec3 a )
  return mix( mix( mix( G( ( 0, 0, 0 ) ), G( ( 1, 0, 0 ) ), u.x ), mix( G( ( 0, 1, 0 ) ), G( ( 1, 1, 0 ) ), u.x ), u.y ), mix( mix( G( ( 0, 0, 1 ) ), G( ( 1, 0, 1 ) ), u.x ), mix( G( ( 0, 1, 1 ) ), G( ( 1, 1, 1 ) ), u.x ), u.y ), u.z ); }
void main() { vec3 p = vec3( vUv, uZ ); vec4 c; float w = 0.0; for ( int i = 0, m = 4; i < 4 * uOne; i ++, m *= 2 ) { c[ i ] = cells( p, m ); w += waves( p, m ) * 4.0 / float( m ); }
  o = vec4( clamp( 0.5 + w * 0.62, 0.0, 1.0 ), c.x * 0.625 + c.y * 0.25 + c.z * 0.125, c.y * 0.625 + c.z * 0.25 + c.w * 0.125, c.z * 0.65 + c.w * 0.35 ); }`

/** Marches through the clouds once for every direction. */
export const MARCH_FRAG = /* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o;
uniform sampler3D tNoise; uniform ivec2 uSteps; /* through the clouds, towards the sun */ uniform vec3 uSunDir; uniform vec3 uShift; uniform vec4 uCloud; /* cover, thickness, tallness, thin high cloud */ uniform vec4 uMore; /* flatness, noise lod bias, softness, 0 */
${CLOUD_MAP_GLSL}
const float R = 2600.0, BASE = 1.3, SPAN = 5.2;
float reach( float y, float h ) { float b = R * y, c = h * ( 2.0 * R + h ); return c / ( b + sqrt( b * b + c ) ); }
float rise( float y, float t ) { float q = t * ( 2.0 * R * y + t ); return q / ( sqrt( R * R + q ) + R ); }
// How deep a point is inside a cloud, as a share of the layer's height: above 0 is inside.
float body( vec3 p, float h, float lod, float fine ) {
  vec3 q = p + uShift;
  float big = textureLod( tNoise, vec3( q.x * 0.0083, 0.31, q.z * 0.0083 ), 0.0 ).r, mid = textureLod( tNoise, vec3( q.z * 0.041, 0.77, q.x * 0.041 ), 0.0 ).r; vec2 puff = textureLod( tNoise, vec3( q.x * 0.083, 0.02 + p.y * 0.07, q.z * 0.083 ), 0.0 ).ga; // changes with height, so walls bulge
  float c = ( big - 0.5 ) * 0.55 + ( mid - 0.5 ) * 1.35 + ( puff.x - 0.45 ) * 1.9 * ( 1.0 - uMore.x ) + 0.5;
  c -= 0.27 * smoothstep( 12.0, 0.5, length( p.xz ) ) * smoothstep( 0.8, 0.5, uCloud.x ); // fair weather keeps the sky overhead open
  float in0 = ( c - 1.06 + uCloud.x * 1.06 ) * 1.5 + max( uCloud.x - 0.85, 0.0 ) * 9.0; in0 += ( 0.04 - clamp( 0.62 - puff.y, 0.0, 0.5 ) * 0.7 ) * smoothstep( 0.4, 0.0, abs( in0 ) ) * ( 1.0 - uMore.x ); // thin rims are torn
  if ( in0 <= 0.0 ) return min( in0 * 0.4, -0.015 );
  float tower = smoothstep( 0.42, 0.7, big ) * smoothstep( 0.35, 0.75, mid ), top = pow( min( in0 * 1.5, 1.0 ), 0.42 ) * mix( mix( 0.13, 0.3, tower ), mix( 0.25, 1.0, tower ), uCloud.z ) - 0.03; top = max( top, uMore.x * 0.28 ); // a closed deck has no thin spots
  vec4 n = textureLod( tNoise, q * vec3( 0.17, 0.21, 0.17 ), lod );
  float grow = 0.3 + 0.7 * smoothstep( 0.0, uMore.x > 0.0 ? 0.16 : clamp( top * 0.4, 0.03, 0.16 ), h ); // flat below, billows above, whatever the size of the cloud; a closed deck stays whole
  float m = top - h - ( ( 1.0 - n.g ) * ( 0.1 + 0.26 * top ) + ( 1.0 - n.b ) * 0.13 + ( 1.0 - n.a ) * 0.04 ) * grow;
  if ( fine > 0.0 && m > -0.07 ) { float l2 = log2( 1.0 + length( p.xz ) * 0.17 ); vec4 e = textureLod( tNoise, q * 0.79 + n.gba * 0.1, l2 ); m -= ( ( 1.0 - e.g ) * 0.062 + ( 1.0 - e.b ) * 0.03 ) * fine * grow; if ( l2 < 2.0 ) m -= ( 1.0 - textureLod( tNoise, q * 3.7 + e.gba * 0.07, l2 ).b ) * 0.022 * fine * ( 1.0 - l2 * 0.5 ); }
  float base = ( n.a - 0.5 ) * 0.03 + ( 1.0 - mid ) * 0.04; return min( m, ( h - base ) * 1.6 );
}
float hg( float c, float g ) { float k = 1.0 + g * g - 2.0 * g * c; return ( 1.0 - g * g ) / ( k * sqrt( k ) ); }
void main() {
  vec2 e = vUv - 0.5; if ( dot( e, e ) > 0.2515 ) { o = vec4( 0.0 ); return; }
  vec3 d = cloudDir( vUv ); float y = max( d.y, 0.0 ), c = dot( d, uSunDir );
  float t = reach( y, BASE ), end = min( reach( y, BASE + SPAN ), t + 70.0 ), noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  float ph0 = mix( hg( c, 0.78 ), hg( c, -0.15 ), 0.45 ), ph1 = mix( hg( c, 0.5 ), hg( c, -0.1 ), 0.5 );
  float T = 1.0, sun = 0.0, amb = 0.0, dist = 0.0, w = 0.0, last = t; bool inside = false; t += noise * 0.1;
  for ( int i = 0; i < uSteps.x; i ++ ) {
    if ( t > end || T < 0.015 ) break;
    float hk = rise( y, t ), h = ( hk - BASE ) / SPAN; vec3 p = vec3( d.x * t, hk, d.z * t ); float lod = log2( 1.0 + t * 0.035 ) + uMore.y, m = body( p, h, lod, 1.0 ), fineStep = 0.022 + t * 0.0046;
    if ( m > 0.0 ) {
      if ( ! inside ) { // find the surface exactly, so that far towers do not fall into slices
        float lo = last, hi = t; for ( int j = 0; j < 5; j ++ ) { float q = 0.5 * ( lo + hi ), hq = rise( y, q ); if ( body( vec3( d.x * q, hq, d.z * q ), ( hq - BASE ) / SPAN, lod, 1.0 ) > 0.0 ) hi = q; else lo = q; }
        inside = true; t = hi + fineStep * 0.5; hk = rise( y, t ); h = ( hk - BASE ) / SPAN; p = vec3( d.x * t, hk, d.z * t ); m = max( body( p, h, lod, 1.0 ), 0.001 );
      }
      float soft = uMore.z + t * 0.0006, dens = smoothstep( 0.0, soft, m ) * uCloud.y * ( 0.5 + 0.5 * smoothstep( 0.0, 0.3, h ) ) * 24.0, tau = 0.0, s = 0.055, at = -0.03 * noise;
      for ( int j = 0; j < uSteps.y; j ++ ) { at += s; vec3 q = p + uSunDir * ( at - s * 0.4 ); float hq = ( q.y - BASE ) / SPAN; if ( hq > 1.0 || hq < -0.02 ) break; float mq = body( q, hq, lod + 0.4 + float( j ) * 0.4, j < 3 ? 1.0 : 0.0 ); tau += smoothstep( 0.0, soft, mq ) * s; s *= SPREAD; }
      tau *= uCloud.y * 24.0;
      float open = body( p + vec3( 0.0, 0.3, 0.0 ), h + 0.3 / SPAN, lod + 0.8, 1.0 ), lift = smoothstep( -0.05, 0.5, h / max( 0.25, uCloud.z ) );
      float a = clamp( 1.0 - smoothstep( -0.08, 0.1, open ), 0.0, 1.0 ) * 0.55 + lift * 0.45;
      float S = ph0 * exp( -tau ) * 0.62 + ph1 * exp( -tau * 0.32 ) * 0.42 + exp( -tau * 0.08 ) * 0.1;
      S *= 1.0 - 0.45 * exp( -dens * 0.16 ) * ( 0.5 - 0.5 * c );
      float step1 = min( fineStep, 0.3 ) * clamp( m / soft, 0.3, 1.0 ), Ts = exp( -dens * step1 ), k = T * ( 1.0 - Ts ); sun += S * k; amb += a * k; dist += t * k; w += k; T *= Ts; last = t; t += step1 * ( 0.9 + 0.2 * noise );
    } else { inside = false; last = t; t += clamp( -m * SPAN * 0.45, fineStep, ( 0.26 + t * 0.008 ) * LEAP ); }
  }
  float A = 1.0 - T; if ( A > 0.97 ) { A = 1.0; }
  // Thin ice clouds, very high and drawn out by the wind.
  float tc = reach( y, 8.5 ); vec2 q = ( d.xz * tc + uShift.zx * 0.7 ); q = vec2( q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6 );
  float w1 = textureLod( tNoise, vec3( q * vec2( 0.006, 0.013 ), 0.13 ), 0.0 ).r, w2 = textureLod( tNoise, vec3( q * vec2( 0.012, 0.045 ) + w1 * 0.55, 0.53 ), 0.0 ).r, w3 = textureLod( tNoise, vec3( q * vec2( 0.05, 0.2 ) + w2 * 0.8, 0.83 ), 0.0 ).r;
  float ci = smoothstep( 0.62 - uCloud.w * 0.35, 1.05 - uCloud.w * 0.25, w1 * 0.55 + w2 * 0.45 + ( w3 - 0.5 ) * 0.35 ) * uCloud.w * 0.75; ci *= smoothstep( 0.0, 0.1, y );
  float cs = ( 0.55 + 0.35 * hg( c, 0.6 ) );
  sun = min( sun, 3.0 * w + 1e-4 ); 
  float add = ci * ( 1.0 - A ); o = vec4( sun + cs * add, amb + 0.9 * add, dist / 80.0 + min( tc, 80.0 ) / 80.0 * add * 0.6, A + add );
}`

/** Softens the picture of the clouds where the march left grain, keeping edges. */
export const SMOOTH_FRAG = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tMap; uniform vec2 uTexel;
void main() { vec4 c = textureLod( tMap, vUv, 0.0 ), s = c * 1.5; float w = 1.5; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) { if ( x == 0 && y == 0 ) continue; vec4 t = textureLod( tMap, vUv + vec2( x, y ) * uTexel, 0.0 ); float k = ( x == 0 || y == 0 ? 1.0 : 0.6 ) * exp( -abs( t.a - c.a ) * 0.8 - abs( t.r - c.r ) * 1.2 ); s += t * k; w += k; } o = s / w; }`

/** A repeating picture of cloud shadows (red) and of patches at two scales (green, blue) for snow and puddles. */
export const SHADE_FRAG = /* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform sampler3D tNoise; uniform float uCover;
void main() { vec2 w = ( textureLod( tNoise, vec3( vUv, 0.4 ), 0.0 ).rg - 0.5 ) * 0.16; float n = textureLod( tNoise, vec3( vUv + w, 0.22 ), 0.0 ).r * 0.62 + textureLod( tNoise, vec3( vUv * 2.0 + w, 0.61 ), 0.0 ).g * 0.38; float t = mix( 0.72, 0.3, uCover );
  float p = textureLod( tNoise, vec3( vUv, 0.93 ), 0.0 ).r, q = textureLod( tNoise, vec3( vUv * 3.0, 0.57 ), 0.0 ).r; o = vec4( 1.0 - smoothstep( t - 0.05, t + 0.08, n ), clamp( ( p - 0.5 ) * 1.7 + 0.5, 0.0, 1.0 ), clamp( ( q - 0.5 ) * 1.7 + 0.5, 0.0, 1.0 ), 1.0 ); }`

/** Clouds of gas between the stars, seen from inside. */
export const SPACE_FRAG = /* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform sampler3D tNoise; uniform mat3 uFace; uniform vec3 uSeed, uGas1, uGas2, uGas3; uniform float uDense;
float hash( vec3 p ) { p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
void main() {
  vec3 d = normalize( uFace * vec3( vUv * 2.0 - 1.0, 1.0 ) ), sum = vec3( 0.0 ); float T = 1.0;
  vec3 pole = normalize( vec3( 0.45, 0.6, 0.66 ) + ( uSeed - 0.5 ) * 0.6 ); float band = exp( -pow( dot( d, pole ) * 2.4, 2.0 ) );
  for ( int i = 0; i < STEPS; i ++ ) {
    float k = float( i ) / float( STEPS ); vec3 p = d * ( 0.15 + 0.13 * k ) + uSeed; vec4 w = textureLod( tNoise, p * 0.8 + 0.37, 0.0 ); p += ( w.rgb - 0.5 ) * 0.17;
    vec4 a = textureLod( tNoise, p, 0.0 ), b = textureLod( tNoise, p * 2.7 + 0.2, 0.0 ), c = textureLod( tNoise, p * 7.3, 0.0 );
    float n = a.r * 0.58 + b.r * 0.28 + c.r * 0.14, dens = smoothstep( 0.5, 0.78, n + band * 0.1 + uDense * 0.04 ), ridge = 1.0 - abs( 2.0 * ( b.r * 0.7 + c.r * 0.3 ) - 1.0 ), thread = pow( ridge, 9.0 ) * smoothstep( 0.44, 0.62, n + band * 0.06 );
    float dust = smoothstep( 0.5, 0.7, b.g * 0.6 + c.g * 0.4 ) * smoothstep( 0.42, 0.6, a.r );
    sum += T * ( uGas1 * dens * 0.9 + uGas2 * ( thread * 0.75 + dens * dens * 0.8 ) + uGas3 * ( pow( dens, 4.0 ) * 1.6 + thread * dens * 0.5 ) ) * ( 0.1 + 0.9 * band ) * 1.1 / float( STEPS ); T *= exp( -( dust * 7.0 + dens * 0.6 ) * 1.6 / float( STEPS ) );
  }
  // the thick of the galaxy: uncounted stars
  float grain = 0.0; vec3 g = d * 210.0; for ( int i = 0; i < 2; i ++ ) { vec3 c = floor( g ), f = fract( g ) - 0.5; float h = hash( c + uSeed * 91.0 ); grain += step( 1.0 - 0.05 - band * 0.16, h ) * smoothstep( 0.45, 0.05, length( f ) ) * ( 0.25 + fract( h * 77.0 ) ); g *= 1.7; }
  sum *= ( 0.22 + 0.9 * dot( sum, vec3( 0.6, 0.9, 0.5 ) ) ) / ( 1.0 + 1.9 * dot( sum, vec3( 0.6, 0.9, 0.5 ) ) );
  sum += vec3( 1.0, 0.93, 0.85 ) * ( band * band * 0.02 * T + grain * ( 0.04 + band * 0.12 ) * ( 0.3 + 0.7 * T ) );
  o = vec4( sum, 1.0 ); }`
