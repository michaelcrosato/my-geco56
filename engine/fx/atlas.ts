// Pictures for particles, marks and ribbons, drawn by the graphics card once at start-up, so a game ships none of them.
// Each is a layer of one texture array. Red, green: which way the surface faces, or how far along a stroke a point is.
// Blue: the hot middle, or the creases between the lobes of a cloud. Alpha: a smooth hill that is cut at any height, so shapes can wear away.
import { BufferGeometry, Float32BufferAttribute, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Texture, UnsignedByteType, Vector2, WebGLArrayRenderTarget, WebGLRenderTarget, WebGLRenderer } from 'three'

interface Sprite {
  /** How many different drawings. */ n: number
  /** GLSL body: p is -1..1 with y up, s is a different number for each drawing. Returns vec4( x, y, mask, field ). */ draw: string
  /** Where the edge sits in the field, and how wide it is. */ cut: number; soft: number
  /** Takes light like a cloud or a drop. */ lit?: 1
  /** How much it adds to what is behind it instead of covering it. Pure light turns white by day; covering a little keeps its colour. */ add?: number
  /** Drawn with the slower program. */ solid?: 1
  /** A little picture: solid colour with a darker rim. */ icon?: 1
  /** Stays soft under the cartoon looks. */ hazy?: 1
}

const sdf = (d: string, mask = '-d * 7.0') => `float d = ${d}; return vec4( 0.0, 0.0, clamp( ${mask}, 0.0, 1.0 ), edge( d ) );`
const table = {
  // clouds
  puff: { n: 4, cut: 0.02, soft: 0.75, lit: 1, solid: 1, draw: 'return cloud( p, s, 1.0 );' },
  ball: { n: 2, cut: 0.05, soft: 0.5, lit: 1, solid: 1, draw: 'return cloud( p, s, 0.0 );' },
  wisp: { n: 3, cut: 0.02, soft: 0.85, lit: 1, draw: 'return bump( p, s, 0 );' },
  splash: { n: 2, cut: 0.32, soft: 0.2, lit: 1, draw: 'return bump( p, s, 1 );' },
  drop: { n: 1, cut: 0.4, soft: 0.2, lit: 1, draw: `vec2 q = p - vec2( 0.0, 0.36 ); float d = length( q ) - 0.5, t = clamp( ( q.y + 1.3 ) / 1.3, 0.0, 1.0 ); d = smin( d, q.y < 0.0 ? abs( q.x ) - 0.46 * t * t : 9.0, 0.12 ); d = max( d, -p.y - 0.95 );
    vec2 n = vec2( q.x / max( 0.5 * ( q.y < 0.0 ? t : 1.0 ), 0.08 ), max( q.y, 0.0 ) * 2.0 - 0.15 ); n *= min( 1.0, 0.95 / max( length( n ), 1e-3 ) ); return vec4( n * 0.8, 0.0, clamp( 0.45 - d * 2.6, 0.0, 1.0 ) );` },
  // light
  glow: { n: 1, hazy: 1, add: 0.7, cut: 0, soft: 1, draw: 'float r = length( p ), k = max( 1.0 - r, 0.0 ); return vec4( p, exp( -r * r * 14.0 ), k * k * ( 0.35 + 0.65 * k ) );' },
  dot: { n: 1, add: 0.5, cut: 0.05, soft: 0.45, draw: 'float r = length( p ); return vec4( p, smoothstep( 0.62, 0.15, r ), max( 1.0 - r, 0.0 ) );' },
  spark: { n: 1, add: 0.5, cut: 0.02, soft: 0.6, draw: 'float y = p.y * 0.5 + 0.5, w = 0.9 * pow( y, 0.8 ) * sqrt( max( 1.0 - pow( y, 7.0 ), 0.0 ) ), f = max( 1.0 - abs( p.x ) / max( w, 1e-3 ), 0.0 ) * smoothstep( 0.0, 0.25, y ); return vec4( 0.0, y, f * f * smoothstep( 0.35, 0.9, y ), f );' },
  glint: { n: 1, add: 0.65, cut: 0.0, soft: 0.5, draw: 'vec2 q = abs( p ); float f = max( 1.0 - sqrt( q.x ) - sqrt( q.y ), 0.0 ); f = max( f * 1.25, 0.6 * exp( -dot( p, p ) * 16.0 ) ); return vec4( p, smoothstep( 0.35, 0.75, f ), min( f, 1.0 ) );' },
  flare: { n: 2, add: 0.65, cut: 0.0, soft: 0.6, draw: `float r = length( p ), a = atan( p.y, p.x ), f = 0.0; for ( float i = 0.0; i < 11.0; i ++ ) { float b = ( i + 0.7 * h1( i + s * 9.0 ) ) * 0.5712, len = mix( 0.42, 1.0, pow( h1( i * 3.0 + s * 5.0 ), 1.6 ) ); float t = cos( a - b ), x = abs( sin( a - b ) ) * r; float w = 0.085 * max( 1.0 - r * t / len, 0.0 );
      if ( t > 0.0 ) f = max( f, ( 1.0 - x / max( w, 1e-4 ) ) * clamp( 1.6 - 1.6 * r / len, 0.0, 1.0 ) ); }
    f = max( f, 1.0 - r * 2.6 ); return vec4( p, smoothstep( 0.55, 0.0, r ), clamp( f, 0.0, 1.0 ) );` },
  rays: { n: 1, hazy: 1, add: 0.6, cut: 0, soft: 1, draw: 'float r = length( p ), a = atan( p.y, p.x ) / 6.2831853 + 0.5; float f = tn( vec2( a * 24.0, 0.5 ), 24.0 ) * 0.6 + tn( vec2( a * 57.0, 3.5 ), 57.0 ) * 0.4; f = smoothstep( 0.35, 0.85, f ) * smoothstep( 1.0, 0.15, r ) * smoothstep( 0.04, 0.3, r ); return vec4( p, f * f, f );' },
  pillar: { n: 1, hazy: 1, add: 0.55, cut: 0, soft: 0.9, draw: 'float x = abs( p.x ), y = p.y * 0.5 + 0.5; float f = max( 1.0 - x, 0.0 ); f *= f * smoothstep( 1.0, 0.25, y ) * smoothstep( 0.0, 0.04, y ); return vec4( 0.0, y, smoothstep( 0.4, 0.0, x ) * smoothstep( 1.0, 0.0, y ), f );' },
  // shapes of force
  burst: { n: 2, add: 0.15, cut: 0.3, soft: 0.12, draw: `float r = length( p ), a = atan( p.y, p.x ) / 6.2831853 + 0.5, n = 11.0 + s * 2.0, i = floor( a * n ), f = fract( a * n ); float k = abs( f - 0.5 ) * 2.0, R = mix( 0.34, mix( 0.62, 0.98, h1( i + s * 7.0 ) ), pow( 1.0 - k, 1.35 ) );
    return vec4( p, smoothstep( 0.0, 0.3, 1.0 - r / ( R * 0.72 ) ), clamp( 0.3 + ( R - r ) * 1.6, 0.0, 1.0 ) * step( r, 1.0 ) );` },
  ring: { n: 1, add: 0.35, cut: 0.02, soft: 0.6, draw: 'float r = length( p ), d = abs( r - 0.86 ); return vec4( atan( p.y, p.x ) / 3.14159, 0.0, smoothstep( 0.05, 0.0, d ), max( 1.0 - d / 0.12, 0.0 ) );' },
  wave: { n: 1, add: 0.35, cut: 0.02, soft: 0.8, draw: 'float r = length( p ), a = atan( p.y, p.x ) / 6.2831853 + 0.5, k = tn( vec2( a * 40.0, r * 1.5 ), 40.0 ); float f = smoothstep( 0.97, 0.92, r ) * pow( smoothstep( 0.25, 0.93, r ), 2.4 ) * mix( 1.0, 0.35 + 0.9 * k, smoothstep( 0.95, 0.6, r ) ); return vec4( a * 2.0 - 1.0, 0.0, smoothstep( 0.84, 0.91, r ) * smoothstep( 0.97, 0.92, r ), f );' },
  slash: { n: 2, add: 0.4, cut: 0.03, soft: 0.45, draw: `vec2 q = p + vec2( 0.0, 0.42 ); float r = length( q ) / 1.36, a = atan( q.x, q.y ) / 1.02; float t = clamp( 1.0 - a * a, 0.0, 1.0 ), th = mix( 0.02, 0.30 + 0.06 * s, pow( t, 0.8 ) ), d = ( 0.985 - r ) / th; float st = tn( vec2( a * 2.2 + s, r * 26.0 ), 999.0 );
    float f = smoothstep( -0.07, 0.06, d ) * pow( clamp( 1.0 - d, 0.0, 1.0 ), 1.15 ) * mix( 1.0, 0.25 + 1.1 * st, smoothstep( 0.1, 0.55, d ) ) * step( abs( a ), 1.0 ) * smoothstep( 0.0, 0.12, t ); return vec4( a, d, smoothstep( 0.34, 0.06, d ) * smoothstep( -0.05, 0.06, d ), f );` },
  arc: { n: 2, add: 0.4, cut: 0.03, soft: 0.45, draw: `float r = length( p ), a = atan( p.x, p.y ) / 2.2, t = clamp( 1.0 - a * a, 0.0, 1.0 ), th = mix( 0.03, 0.42, pow( t, 0.7 ) ), d = ( 0.97 - r ) / th, st = tn( vec2( a * 3.0 + s * 5.0, r * ( 17.0 + 9.0 * s ) ), 999.0 );
    float f = smoothstep( -0.05, 0.04, d ) * pow( clamp( 1.0 - d, 0.0, 1.0 ), 1.2 ) * mix( 1.0, 0.2 + 1.15 * st, smoothstep( 0.06, 0.5, d ) ) * step( abs( a ), 1.0 ) * smoothstep( 0.0, 0.2, t ); return vec4( a, d, smoothstep( 0.26, 0.04, d ) * smoothstep( -0.04, 0.05, d ) * smoothstep( 0.0, 0.6, t ), f );` },
  cut: { n: 1, add: 0.45, cut: 0.05, soft: 0.4, draw: 'float t = clamp( 1.0 - p.y * p.y, 0.0, 1.0 ), w = 0.5 * pow( t, 2.2 ) + 0.01, f = max( 1.0 - abs( p.x ) / w, 0.0 ) * smoothstep( 0.0, 0.1, t ); return vec4( p.y, p.x, smoothstep( 0.35, 0.8, f ), f );' },
  bolt: { n: 4, add: 0.55, cut: 0.0, soft: 0.8, draw: `float y = p.y, k = 1.0 - y * y, x = ( ( tn( vec2( y * 2.3 + s * 5.0, s ), 99.0 ) - 0.5 ) * 0.9 + ( tn( vec2( y * 6.0 + s * 3.0, s + 4.0 ), 99.0 ) - 0.5 ) * 0.42 + ( tn( vec2( y * 15.0, s + 9.0 ), 99.0 ) - 0.5 ) * 0.17 ) * min( 1.0, k * 2.2 );
    float d = abs( p.x - x ), b = sign( h1( s + 3.0 ) - 0.5 ), y2 = ( y + 0.35 ) * 1.2, x2 = x + b * ( y2 - 0.1 ) * 0.7 + ( tn( vec2( y * 9.0, s + 20.0 ), 99.0 ) - 0.5 ) * 0.3; float d2 = y2 > 0.1 && y2 < 0.8 ? abs( p.x - x2 ) + 0.02 + y2 * 0.04 : 9.0; d = min( d, d2 );
    float f = max( clamp( 1.0 - d / 0.05, 0.0, 1.0 ), 0.38 * exp( -d * 9.0 ) ) * smoothstep( 0.0, 0.12, k ); return vec4( 0.0, y, smoothstep( 0.05, 0.01, d ), f );` },
  swirl: { n: 1, add: 0.35, cut: 0.05, soft: 0.7, draw: 'float r = length( p ), a = atan( p.y, p.x ); float w = a * 3.0 + log( max( r, 0.02 ) ) * 6.5; float f = pow( 0.5 + 0.5 * cos( w ), 1.4 ) * 0.75 + 0.45 * tn( vec2( w * 0.9549 * 0.5 + 40.0, r * 5.0 ), 3.0 ); f *= smoothstep( 1.0, 0.62, r ) * smoothstep( 0.02, 0.3, r ); return vec4( p, smoothstep( 0.5, 0.95, f ), clamp( f, 0.0, 1.0 ) );' },
  flame: { n: 4, add: 0.35, cut: 0.03, soft: 0.6, draw: `float y = clamp( p.y * 0.52 + 0.5, 0.0, 1.0 ); vec2 q = p; q.x += ( tn( vec2( p.y * 1.6 + s * 7.0, s ), 99.0 ) - 0.5 ) * 1.1 * y; float w = 0.66 * pow( 1.0 - y, 0.72 ) * pow( smoothstep( 0.0, 0.3, y ), 0.5 ) + 1e-3; float f = 1.0 - abs( q.x ) / w;
    float n = fbm( vec2( p.x * 2.6, p.y * 1.5 - s * 4.0 ) + s * 13.0 ); f = clamp( f * 1.15 - ( n - 0.28 ) * mix( 0.25, 1.5, y ), 0.0, 1.0 ); return vec4( q.x / w, y, f * f * ( 1.15 - y ), f );` },
  // little pictures
  bubble: { n: 1, add: 0.35, cut: 0.02, soft: 0.5, draw: 'float r = length( p ) / 0.94, f = r < 1.0 ? 0.12 + 0.88 * pow( r, 5.0 ) : max( 1.0 - ( r - 1.0 ) * 24.0, 0.0 ); float hl = smoothstep( 0.2, 0.06, length( p - vec2( -0.36, 0.4 ) ) ) + 0.7 * smoothstep( 0.1, 0.02, length( p - vec2( 0.4, -0.45 ) ) ); return vec4( p / 0.94, hl, clamp( max( f, hl ), 0.0, 1.0 ) );' },
  flake: { n: 2, add: 0.2, cut: 0.34, soft: 0.2, draw: `float r = length( p ), a = mod( atan( p.y, p.x ), 1.0471976 ) - 0.5235988; vec2 q = r * vec2( cos( a ), abs( sin( a ) ) ); float d = max( q.y - 0.05, q.x - 0.92 ); for ( float i = 0.0; i < 3.0; i ++ ) { float x = 0.32 + i * 0.2 + s * 0.05, l = ( 0.3 - i * 0.07 ) * mix( 0.8, 1.2, h1( s + i ) ); vec2 u = q - vec2( x, 0.0 );
      float t = clamp( dot( u, vec2( 0.62, 0.785 ) ), 0.0, l ); d = min( d, length( u - vec2( 0.62, 0.785 ) * t ) - 0.036 ); } d = min( d, r - 0.13 ); return vec4( p, clamp( -d * 12.0, 0.0, 1.0 ), edge( d ) );` },
  star: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'float a = abs( mod( atan( p.x, p.y ) + 0.6283185, 1.2566371 ) - 0.6283185 ); vec2 q = length( p ) * vec2( sin( a ), cos( a ) ), t = vec2( 0.0, 0.86 ), e = vec2( 0.2586, 0.3559 ); ' + sdf('dot( q - t, normalize( vec2( t.y - e.y, e.x ) ) ) - 0.06') },
  heart: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'vec2 q = vec2( abs( p.x ), p.y + 0.62 ) / 1.3; float e = q.x + q.y > 1.0 ? length( q - vec2( 0.25, 0.75 ) ) - 0.3535534 : sqrt( min( dot( q - vec2( 0.0, 1.0 ), q - vec2( 0.0, 1.0 ) ), dot( q - 0.5 * max( q.x + q.y, 0.0 ), q - 0.5 * max( q.x + q.y, 0.0 ) ) ) ) * sign( q.x - q.y ); ' + sdf('e * 1.3 - 0.04') },
  plus: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'vec2 q = abs( p ); if ( q.y > q.x ) q = q.yx; ' + sdf('length( max( q - vec2( 0.62, 0.17 ), 0.0 ) ) - 0.1') },
  note: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'vec2 q = p - vec2( -0.22, -0.56 ); q = mat2( 0.94, 0.34, -0.34, 0.94 ) * q; float d1 = ( length( q / vec2( 0.34, 0.24 ) ) - 1.0 ) * 0.25, d2 = max( abs( p.x - 0.08 ) - 0.075, max( -0.56 - p.y, p.y - 0.8 ) ), fx = p.x - 0.08, d3 = max( abs( p.y - ( 0.72 - fx * 0.75 - fx * fx * 0.5 ) ) - 0.17 * ( 1.0 - fx * 0.7 ), max( -fx, fx - 0.6 ) ); ' + sdf('min( d1, min( d2, d3 ) ) - 0.02') },
  skull: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'float d1 = length( p - vec2( 0.0, 0.2 ) ) - 0.62, d2 = length( max( abs( p - vec2( 0.0, -0.5 ) ) - vec2( 0.27, 0.2 ), 0.0 ) ) - 0.1; float h = min( d1, d2 ); vec2 q = vec2( abs( p.x ), p.y ); h = max( h, 0.18 - length( ( q - vec2( 0.26, 0.1 ) ) * vec2( 1.0, 0.9 ) ) ); h = max( h, 0.07 - length( ( p - vec2( 0.0, -0.18 ) ) * vec2( 1.0, 0.6 ) ) ); h = max( h, 0.035 - abs( abs( p.x ) - 0.12 ) - step( -0.42, p.y ) ); ' + sdf('h') },
  zed: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'float d1 = max( abs( abs( p.y ) - 0.5 ) - 0.1, abs( p.x ) - 0.52 ); vec2 q = p - vec2( 0.0 ); float d2 = max( max( abs( dot( q, normalize( vec2( 1.0, -0.88 ) ) ) ) - 0.1, abs( p.y ) - 0.5 ), abs( p.x ) - 0.52 ); ' + sdf('min( d1, d2 ) - 0.04') },
  arrow: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'vec2 q = vec2( abs( p.x ), p.y ); float d1 = abs( dot( q - vec2( 0.0, 0.55 ), vec2( 0.7071 ) ) ) - 0.14, d2 = q.x - 0.68; ' + sdf('max( d1, d2 ) - 0.04') },
  bang: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'float w = mix( 0.1, 0.24, smoothstep( -0.3, 0.8, p.y ) ), d1 = max( abs( p.x ) - w, max( -0.24 - p.y, p.y - 0.8 ) ), d2 = length( p - vec2( 0.0, -0.62 ) ) - 0.17; ' + sdf('min( d1, d2 ) - 0.03') },
  what: { n: 1, icon: 1, cut: 0.4, soft: 0.16, draw: 'vec2 q = p - vec2( 0.0, 0.36 ); float a = atan( q.x, q.y ), d1 = a > -1.9 && a < 2.4 ? abs( length( q ) - 0.34 ) - 0.1 : 9.0; vec2 e = p - vec2( 0.0, -0.1 ); d1 = min( d1, max( abs( e.x ) - 0.1, abs( e.y ) - 0.15 ) ); d1 = min( d1, length( p - vec2( 0.13, 0.06 ) ) - 0.12 ); ' + sdf('min( d1, length( p - vec2( 0.0, -0.6 ) ) - 0.13 ) - 0.02') },
  rune: { n: 6, add: 0.35, cut: 0.36, soft: 0.2, draw: `float d = 9.0; for ( float i = 0.0; i < 4.0; i ++ ) { vec2 a = floor( vec2( h1( s * 11.0 + i ), h1( s * 17.0 + i * 3.0 ) ) * vec2( 2.99, 3.99 ) ), b = floor( vec2( h1( s * 23.0 + i * 5.0 ), h1( s * 31.0 + i * 7.0 ) ) * vec2( 2.99, 3.99 ) ); if ( i < 1.0 ) { a = vec2( floor( h1( s ) * 2.99 ), 0.0 ); b = vec2( a.x, 3.0 ); }
      a = ( a - vec2( 1.0, 1.5 ) ) * vec2( 0.42, 0.46 ); b = ( b - vec2( 1.0, 1.5 ) ) * vec2( 0.42, 0.46 ); vec2 u = p - a, v = b - a; d = min( d, length( u - v * clamp( dot( u, v ) / max( dot( v, v ), 1e-3 ), 0.0, 1.0 ) ) - 0.055 ); }
    return vec4( p, clamp( -d * 14.0, 0.0, 1.0 ), max( edge( d ), 0.3 * exp( -max( d, 0.0 ) * 8.0 ) * smoothstep( 1.0, 0.8, max( abs( p.x ), abs( p.y ) ) ) ) );` },
  shard: { n: 2, cut: 0.4, soft: 0.14, lit: 1, draw: 'float y = p.y * 0.5 + 0.5, k = 0.3 + 0.12 * s, w = 0.34 * min( y / k, ( 1.0 - y ) / ( 1.0 - k ) ), d = abs( p.x ) - w; float side = p.x + ( y - 0.5 ) * 0.22 * ( s - 0.5 ) > 0.0 ? 1.0 : -1.0; return vec4( side * 0.65, y > k ? 0.45 : -0.45, side > 0.0 ? 0.55 : 0.1, clamp( 0.5 - d * 6.0, 0.0, 1.0 ) );' },
  hex: { n: 1, add: 0.4, cut: 0.05, soft: 0.6, draw: 'vec2 q = abs( p ); float d = max( dot( q, vec2( 0.5, 0.8660254 ) ), q.x ) - 0.84; float f = max( 1.0 - abs( d ) / 0.09, d < 0.0 ? 0.25 + d * 0.15 : 0.0 ); return vec4( p, smoothstep( 0.04, 0.0, abs( d ) ), clamp( f, 0.0, 1.0 ) );' },
  square: { n: 1, cut: 0.4, soft: 0.16, draw: sdf('max( abs( p.x ), abs( p.y ) ) - 0.86') },
  // marks
  crack: { n: 2, add: 0.4, cut: 0.05, soft: 0.5, draw: `float f = 0.0, r = length( p ); for ( float i = 0.0; i < 9.0; i ++ ) { float a = ( i + 0.75 * h1( i + s * 9.0 ) ) * 0.698, len = mix( 0.5, 0.98, h1( i * 2.0 + s * 5.0 ) ); vec2 e = vec2( cos( a ), sin( a ) ); float x = dot( p, e ), y = dot( p, vec2( -e.y, e.x ) ); if ( x < 0.0 ) continue;
      float z = ( tn( vec2( x * 7.0, i + s * 9.0 ), 99.0 ) - 0.5 ) * 0.34 * x + ( tn( vec2( x * 19.0, i + s * 9.0 + 40.0 ), 99.0 ) - 0.5 ) * 0.09 * min( 1.0, x * 4.0 ); float w = 0.075 * max( 1.0 - x / len, 0.0 ) + 0.004; f = max( f, ( 1.0 - abs( y - z ) / w ) * step( x, len ) );
    float bx = x - len * 0.42, by = y - z - bx * ( h1( i + s ) > 0.5 ? 0.75 : -0.75 ); if ( bx > 0.0 ) f = max( f, ( 1.0 - abs( by ) / ( 0.045 * max( 1.0 - bx / 0.34, 0.0 ) + 0.002 ) ) * step( bx, 0.34 ) ); } f = max( f, 1.0 - r / 0.13 ); return vec4( p, smoothstep( 0.75, 0.0, r ), clamp( f, 0.0, 1.0 ) );` },
  scorch: { n: 1, cut: 0.02, soft: 0.8, draw: 'float r = length( p ), a = atan( p.y, p.x ) / 6.2831853 + 0.5; float k = tn( vec2( a * 34.0, 0.5 ), 34.0 ) * 0.6 + tn( vec2( a * 80.0, 5.5 ), 80.0 ) * 0.4, n = fbm( p * 4.0 + 3.0 ); float f = smoothstep( 1.0, 0.1, r / mix( 0.62, 1.0, k ) ) * ( 0.65 + 0.6 * n ); return vec4( p, smoothstep( 0.5, 0.0, r ) * n, clamp( f, 0.0, 1.0 ) );' },
  splat: { n: 4, cut: 0.4, soft: 0.14, lit: 1, draw: 'return bump( p, s, 2 );' },
  pool: { n: 3, cut: 0.4, soft: 0.12, lit: 1, draw: 'float r = length( p ) + ( fbm( p * 1.1 + s * 11.0 ) - 0.5 ) * 0.8 + ( tn( p * 6.0 + s * 5.0, 99.0 ) - 0.5 ) * 0.1; return vec4( 0.0, 0.0, 0.5, smoothstep( 0.9, 0.62, r ) * smoothstep( 1.0, 0.9, length( p ) ) );' },
  blob: { n: 1, hazy: 1, cut: 0, soft: 1, draw: 'float r = min( length( p ), 1.0 ); r = 1.0 - r * r; return vec4( p, r, r * r );' },
  foot: { n: 1, cut: 0.35, soft: 0.3, draw: 'vec2 q = p * vec2( 1.0, 1.0 ); float d1 = ( length( ( q - vec2( 0.0, 0.3 ) ) / vec2( 0.36, 0.55 ) ) - 1.0 ) * 0.36, d2 = ( length( ( q - vec2( 0.0, -0.6 ) ) / vec2( 0.27, 0.27 ) ) - 1.0 ) * 0.27; float t = 0.05 - abs( fract( p.y * 4.0 ) - 0.5 ) * 0.22; ' + sdf('max( min( d1, d2 ), t )') },
  paw: { n: 1, cut: 0.35, soft: 0.3, draw: 'float d = ( length( ( p - vec2( 0.0, -0.25 ) ) / vec2( 0.42, 0.34 ) ) - 1.0 ) * 0.34; vec2 q = vec2( abs( p.x ), p.y ); d = min( d, ( length( ( q - vec2( 0.2, 0.52 ) ) / vec2( 0.14, 0.2 ) ) - 1.0 ) * 0.14 ); d = min( d, ( length( ( q - vec2( 0.55, 0.2 ) ) / vec2( 0.13, 0.18 ) ) - 1.0 ) * 0.13 ); return vec4( p, 0.5, edge( d ) );' },
  claw: { n: 1, add: 0.4, cut: 0.1, soft: 0.4, draw: 'float f = 0.0; for ( float i = -1.0; i < 1.5; i ++ ) { float x = p.x - i * 0.5 - p.y * 0.18 + p.y * p.y * 0.2, t = clamp( 1.0 - pow( abs( p.y + i * 0.08 ) / 0.92, 2.0 ), 0.0, 1.0 ); f = max( f, 1.0 - abs( x ) / ( 0.15 * t + 1e-3 ) ); } return vec4( p, smoothstep( 0.3, 0.8, f ), clamp( f, 0.0, 1.0 ) );' },
  hole: { n: 1, cut: 0.05, soft: 0.6, draw: 'float r = length( p ), a = atan( p.y, p.x ) / 6.2831853 + 0.5, k = tn( vec2( a * 13.0, 1.5 ), 13.0 ); float f = max( smoothstep( 0.42, 0.24, r ), 0.55 * smoothstep( 0.35 + 0.6 * k, 0.2, r ) ); return vec4( p, smoothstep( 0.3, 0.2, r ), f );' },
} satisfies Record<string, Sprite>

export type SpriteName = keyof typeof table
export const SPRITES = table as Record<SpriteName, Sprite>
/** First layer of each picture. */
export const LAYER = {} as Record<SpriteName, number>
export let LAYERS = 0
for (const k in SPRITES) { LAYER[k as SpriteName] = LAYERS; LAYERS += SPRITES[k as SpriteName].n }

const LIB = /* glsl */`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform float uVar; uniform int uKind;
uint uh( uint x ) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ ( x >> 16 ); }
float h1( float n ) { return float( uh( floatBitsToUint( n + 1.5 ) ) ) / 4294967295.0; }
float h2( vec2 i ) { ivec2 q = ivec2( floor( i ) ); return float( uh( uint( q.x ) * 1597334677u ^ uh( uint( q.y ) + 77u ) ) ) / 4294967295.0; }
float h3( vec3 i ) { ivec3 q = ivec3( floor( i ) ); return float( uh( uint( q.x ) * 1597334677u ^ uh( uint( q.y ) + 77u ^ uh( uint( q.z ) + 991u ) ) ) ) / 4294967295.0; }
/* smooth noise that repeats along x after w */ float tn( vec2 p, float w ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float a = mod( i.x, w ), b = mod( i.x + 1.0, w ); return mix( mix( h2( vec2( a, i.y ) ), h2( vec2( b, i.y ) ), f.x ), mix( h2( vec2( a, i.y + 1.0 ) ), h2( vec2( b, i.y + 1.0 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 4; i ++ ) { s += a * tn( p, 4096.0 ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3; a *= 0.5; } return s / 0.9375; }
float vn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0.0, 1.0 ); return mix( mix( mix( h3( i ), h3( i + e.yxx ), f.x ), mix( h3( i + e.xyx ), h3( i + e.yyx ), f.x ), f.y ), mix( mix( h3( i + e.xxy ), h3( i + e.yxy ), f.x ), mix( h3( i + e.xyy ), h3( i + e.yyy ), f.x ), f.y ), f.z ); }
float smin( float a, float b, float k ) { float h = max( k - abs( a - b ), 0.0 ) / k; return min( a, b ) - h * h * k * 0.25; }
float edge( float d ) { return clamp( 0.45 - d * 3.2, 0.0, 1.0 ); }
`
const SOLID = LIB + /* glsl */`
/* always 1, but the compiler does not know: written out one after the other these loops take a driver four seconds to translate, as loops a tenth of one */ uniform float uMany;
/* distance to a heap of balls: big ones around the middle, small ones on top of them */
float lump( vec3 p, float s, float fine ) {
  float d = length( p ) - 0.38, n = ( fine > 0.5 ? 10.0 : 7.0 ) * uMany;
  for ( float i = 0.0; i < n; i ++ ) { float y = 1.0 - 2.0 * ( i + 0.5 ) / n, r = sqrt( 1.0 - y * y ), a = i * 2.39996 + s * 2.1 + h1( i + s * 31.0 ) * 1.3; d = smin( d, length( p - vec3( cos( a ) * r, y, sin( a ) * r ) * mix( 0.3, 0.52, h1( i * 3.0 + s * 7.0 ) ) ) - mix( 0.24, 0.4, h1( i * 5.0 + s * 3.0 ) ), 0.07 ); }
  if ( fine < 0.5 ) return d;
  for ( float i = 0.0; i < 26.0 * uMany; i ++ ) { float y = 1.0 - 2.0 * ( i + 0.5 ) / 26.0, r = sqrt( 1.0 - y * y ), a = i * 2.39996 + s * 4.7 + h1( i + s * 13.0 ) * 1.1; vec3 e = vec3( cos( a ) * r, y, sin( a ) * r ); d = smin( d, length( p - e * mix( 0.5, 0.7, h1( i * 3.0 + s * 17.0 ) ) ) - mix( 0.08, 0.21, h1( i * 5.0 + s * 23.0 ) ), 0.1 ); }
  return d + ( vn( p * 4.2 + s * 9.0 ) - 0.5 ) * 0.1;
}
vec4 cloud( vec2 p, float s, float fine ) {
  float sum = 0.0, z = 0.0, w = 0.0; const int N = 32; float dz = 1.9 / float( N );
  for ( float i = 0.0; i < float( N ) * uMany; i ++ ) { float h = 0.95 - ( i + 0.5 ) * dz, r = smoothstep( 0.04, -0.12, lump( vec3( p, h ), s, fine ) ), t = exp( -sum * 7.0 ); sum += r * dz; z += h * r * t; w += r * t; }
  if ( w < 1e-4 ) return vec4( 0.0 );
  vec3 q = vec3( p, z / w ); vec2 e = vec2( mix( 0.03, 0.075, fine ), 0.0 ); float d = lump( q, s, fine );
  vec3 g = normalize( vec3( lump( q + e.xyy, s, fine ), lump( q + e.yxy, s, fine ), lump( q + e.yyx, s, fine ) ) - d + 1e-5 );
  float open = clamp( ( lump( q + g * 0.2, s, fine ) - d ) / 0.2, 0.0, 1.0 ); g = normalize( mix( g, normalize( q + 1e-4 ), 0.3 ) );
  return vec4( g.xy, clamp( ( 1.0 - open ) * 2.2, 0.0, 1.0 ), 1.0 - exp( -sum * 2.2 ) );
}`
const FLAT = LIB + /* glsl */`
float soft2( vec2 p ) { return tn( p, 4096.0 ) * 0.68 + tn( mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3, 4096.0 ) * 0.32; }
float hill( vec2 p, float s, int kind ) {
  if ( kind == 0 ) { vec2 q = p * 0.95 + s * 17.0; q += ( vec2( soft2( q * 1.2 ), soft2( q * 1.2 + 31.0 ) ) - 0.5 ) * 1.7; float f = soft2( q * vec2( 2.1, 1.3 ) ); f = mix( f, 1.0 - abs( 2.0 * f - 1.0 ), 0.55 ); float r = length( p ) + ( soft2( p * 1.6 + s * 5.0 ) - 0.5 ) * 0.7; return clamp( smoothstep( 0.98, 0.0, r ) * smoothstep( 0.18, 0.85, f ) * 1.3, 0.0, 1.0 ); }
  if ( kind == 1 ) { float f = 0.0; for ( float i = 0.0; i < 15.0; i ++ ) { float a = h1( i + s * 13.0 ) * 6.2831853, r = pow( h1( i * 3.0 + s * 5.0 ), 0.7 ) * 0.72, z = mix( 0.09, 0.3, pow( h1( i * 7.0 + s ), 1.5 ) ) * ( 1.0 - r * 0.5 ); vec2 u = p - vec2( cos( a ), sin( a ) ) * r, e = vec2( cos( a ), sin( a ) ); u = vec2( dot( u, e ) * 0.62, dot( u, vec2( -e.y, e.x ) ) ); f += exp( -dot( u, u ) / ( z * z ) * 1.3 ); } return 1.0 - exp( -f * 0.85 ); }
  float d = length( p * vec2( 1.0, 1.08 ) ) - 0.36;
  for ( float i = 0.0; i < 9.0; i ++ ) { float b = ( i + 0.8 * h1( i + s * 13.0 ) ) * 0.698, q = mix( 0.36, 0.66, h1( i * 3.0 + s * 5.0 ) ), z = mix( 0.2, 0.08, ( q - 0.36 ) / 0.3 ); vec2 e = vec2( cos( b ), sin( b ) ), u = p - e * clamp( dot( p, e ), 0.0, q ); d = smin( d, length( p - e * q ) - z, 0.16 ); d = smin( d, length( u ) - 0.045, 0.1 ); }
  for ( float i = 0.0; i < 8.0; i ++ ) { float b = h1( i + s * 23.0 ) * 6.2831853, q = mix( 0.66, 0.88, h1( i * 3.0 + s * 7.0 ) ); d = min( d, length( p - vec2( cos( b ), sin( b ) ) * q ) - mix( 0.03, 0.085, h1( i * 5.0 + s ) ) ); } return clamp( 0.45 - d * 2.4, 0.0, 1.0 );
}
vec4 bump( vec2 p, float s, int kind ) { float e = kind == 0 ? 0.09 : 0.03, f = hill( p, s, kind ); vec2 g = vec2( f - hill( p + vec2( e, 0.0 ), s, kind ), f - hill( p + vec2( 0.0, e ), s, kind ) ) / e; g *= kind == 0 ? 0.8 : kind == 1 ? 0.55 : 0.4; g /= sqrt( 1.0 + dot( g, g ) ); return vec4( g, kind == 0 ? 1.0 - f : smoothstep( 0.55, 0.95, f ), f ); }`

/** Four kinds of noise that repeat: two smooth ones, billows, and cells. Shared by everything that burns, drifts or crackles. */
const NOISE = LIB + /* glsl */`
vec2 ga( vec2 c, float s ) { float a = h2( c + s ) * 6.2831853; return vec2( cos( a ), sin( a ) ); }
float pn( vec2 p, float w, float s ) { vec2 i = floor( p ), f = fract( p ), k = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ), e = vec2( 1.0, 0.0 ); vec2 a = mod( i, w ), b = mod( i + 1.0, w ); return 0.5 + 0.72 * mix( mix( dot( ga( a, s ), f ), dot( ga( vec2( b.x, a.y ), s ), f - e ), k.x ), mix( dot( ga( vec2( a.x, b.y ), s ), f - e.yx ), dot( ga( b, s ), f - 1.0 ), k.x ), k.y ); }
float pf( vec2 u, float w, float s ) { float r = 0.0, a = 0.5; for ( int i = 0; i < 5; i ++ ) { r += a * pn( u * w, w, s + float( i ) * 57.0 ); w *= 2.0; a *= 0.5; } return r / 0.96875; }
float cell( vec2 u, float w ) { vec2 p = u * w, i = floor( p ), f = fract( p ); float d = 9.0; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) { vec2 g = vec2( x, y ), c = mod( i + g, w ); vec2 r = g + vec2( h2( c + 300.0 ), h2( c + 700.0 ) ) - f; d = min( d, dot( r, r ) ); } return sqrt( d ); }
void main() { float b = 0.0, a = 0.5, w = 5.0; for ( int i = 0; i < 4; i ++ ) { b += a * abs( pn( vUv * w, w, 900.0 + float( i ) * 31.0 ) * 2.0 - 1.0 ) * 1.35; w *= 2.0; a *= 0.5; }
  o = vec4( smoothstep( 0.2, 0.8, pf( vUv, 4.0, 0.0 ) ), smoothstep( 0.2, 0.8, pf( vUv, 4.0, 500.0 ) ), clamp( b * 1.7, 0.0, 1.0 ), clamp( 1.0 - cell( vUv, 7.0 ) * 0.75 - cell( vUv, 15.0 ) * 0.25, 0.0, 1.0 ) ); }`

/** A moving picture from the library. Its frames become layers after the built-in ones. */
export interface Book { map: Texture; cols: number; rows: number; frames: number; /** Smoke in greys, flames as heat, or smoke with fire in it. */ kind: 0 | 1 | 2 }
const BOOK = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform float uVar; uniform int uKind; uniform sampler2D uMap; uniform vec2 uGrid;
void main() { vec2 c = vec2( mod( uVar, uGrid.x ), floor( uVar / uGrid.x ) ); vec4 s = textureLod( uMap, ( c + vec2( vUv.x, 1.0 - vUv.y ) ) / uGrid, 0.0 ); float l = max( s.r, max( s.g, s.b ) ), k = l / max( s.a, 0.02 );
  o = uKind == 1 ? vec4( 0.5, 0.5, l * l, l ) : uKind == 0 ? vec4( 0.5, 0.5, clamp( 1.0 - k * 1.25, 0.0, 1.0 ), s.a ) : vec4( 0.5, 0.5, smoothstep( 0.12, 0.85, k ), s.a ); vec2 e = abs( vUv - 0.5 ); o.a *= smoothstep( 0.5, 0.48, max( e.x, e.y ) ); }`

/** Draws every picture. size is the width of one, in pixels. The programs are compiled in the background first, if later is there to say when to draw; done gets the pictures and the noise. */
export function drawAtlas(gl: WebGLRenderer, size: number, books: Book[], done: (atlas: Texture, noise: Texture) => void, later?: (draw: () => void) => void) {
  const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); geo.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
  const scene = new Scene(), cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1), mat = (frag: string) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: frag, uniforms: { uVar: { value: 0 }, uKind: { value: 0 }, uMap: { value: null }, uGrid: { value: new Vector2() }, uMany: { value: 1 } }, depthTest: false, depthWrite: false, blending: NoBlending })
  const names = Object.keys(SPRITES) as SpriteName[], main = (solid: boolean) => `\n${names.filter((k) => !!SPRITES[k].solid === solid).map((k) => `vec4 d_${k}( vec2 p, float s ) { ${SPRITES[k].draw} }`).join('\n')}
void main() { vec2 p = vUv * 2.0 - 1.0; float s = uVar; vec4 c = vec4( 0.0 ); ${names.map((k, i) => !!SPRITES[k].solid === solid ? `if ( uKind == ${i} ) c = d_${k}( p, s );` : '').filter(Boolean).join(' else ')}
  c.a *= smoothstep( 1.0, 0.95, max( abs( p.x ), abs( p.y ) ) ); o = vec4( c.xy * 0.5 + 0.5, c.zw ); }`
  const mats = [mat(SOLID + main(true)), mat(FLAT + main(false)), mat(NOISE), ...(books.length ? [mat(BOOK)] : [])], quads = mats.map((m) => { const q = new Mesh(geo, m); q.frustumCulled = false; scene.add(q); return q })
  const draw = () => {
    const opt = { format: RGBAFormat, type: UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter } as const
    const atlas = new WebGLArrayRenderTarget(size, size, LAYERS + books.reduce((n, b) => n + b.frames, 0), opt), clouds = new WebGLRenderTarget(256, 256, { ...opt, wrapS: RepeatWrapping, wrapT: RepeatWrapping })
    const before = gl.getRenderTarget(), auto = gl.autoClear, only = (i: number) => quads.forEach((q, j) => { q.visible = i === j }); gl.autoClear = false
    names.forEach((k, i) => { for (let v = 0; v < SPRITES[k].n; v++) { const n = SPRITES[k].solid ? 0 : 1; only(n); mats[n].uniforms.uVar.value = v; mats[n].uniforms.uKind.value = i; gl.setRenderTarget(atlas, LAYER[k] + v); gl.render(scene, cam) } })
    let at = LAYERS; for (const b of books) { only(3); const U = mats[3].uniforms; U.uMap.value = b.map; U.uGrid.value.set(b.cols, b.rows); U.uKind.value = b.kind; for (let f = 0; f < b.frames; f++) { U.uVar.value = f; gl.setRenderTarget(atlas, at++); gl.render(scene, cam) } b.map.dispose(); (b.map.image as ImageBitmap).close() }
    only(2); gl.setRenderTarget(clouds); gl.render(scene, cam); gl.setRenderTarget(before); gl.autoClear = auto
    // Smaller versions are made once, at the end, instead of after every layer.
    const ctx = gl.getContext() as WebGL2RenderingContext, handle = (t: any) => (gl.properties.get(t) as any).__webglTexture
    for (const [kind, t] of [[ctx.TEXTURE_2D_ARRAY, atlas.texture], [ctx.TEXTURE_2D, clouds.texture]] as const) { gl.state.bindTexture(kind, handle(t)); ctx.generateMipmap(kind) }
    for (const m of mats) m.dispose(); geo.dispose(); done(atlas.texture, clouds.texture)
  }
  // Drawn when all other shaders are there too: a question about one of them makes some drivers finish all that are waiting.
  if (!later) draw(); else { const was = gl.getRenderTarget(), t = new WebGLRenderTarget(1, 1, { depthBuffer: false }) /* a program made for the screen is not the one for a texture */; gl.setRenderTarget(t); void gl.compileAsync(scene, cam).then(() => later(draw)); gl.setRenderTarget(was); t.dispose() }
}
