// The skin of everything in a level that is made in code: scanned relief, chipped paint, bare edges, rust, grain and weave, laid over
// the shapes by the metres of each piece. One picture, one more fetch or two for a pixel, no triangles.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping } from 'three'
import type { Game } from '../../game'
import { sculptMaterial } from '../../render/sculpt'

const FIT = { gScans: { value: blank() as DataArrayTexture }, gFitOn: { value: 0 } }
function blank() { const t = new DataArrayTexture(new Uint8Array(28).fill(128), 1, 1, 7); t.needsUpdate = true; return t }
/** Cuts the strip of scans into layers, once. */
function scans(g: Game) {
  if (FIT.gFitOn.value || !g.assets.has('texture', 'worn_scans')) return
  const strip = g.assets.texture('worn_scans'), im = strip.image as ImageBitmap, n = Math.min(im.width, g.render.quality.name === 'low' ? 256 : 512), k = Math.round(im.height / im.width), c = document.createElement('canvas'); c.width = n; c.height = n * k
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0, n, n * k); const t = new DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, n * k).data.buffer), n, n, k)
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = g.render.quality.name === 'low' ? 1 : 4; t.needsUpdate = true; FIT.gScans.value.dispose(); FIT.gScans.value = t; FIT.gFitOn.value = 1; c.width = 0; strip.spend()
}
const PARS = /* glsl */`
#include <common>
uniform highp sampler2DArray gScans; uniform float gFitOn; varying vec4 vFit; varying float vFitAt; vec2 fitN = vec2( 0.0 ), fitUv = vec2( 0.0 ); float fitRough = 0.0, fitMetal = -1.0;
float fitH( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x * 17.0 ); }`
// kind: 1 paint, 2 bare metal, 3 wood, 4 cloth, 5 leather, rubber, plastic, 6 paper, card and what has no name, 7 enamel, 8 print, 9 gloss, 10 flesh, 11 ice
const SKIN = /* glsl */`#include <color_fragment>
if ( gFitOn > 0.5 && vGMat.z > -0.001 && vGMat.z < 0.01 ) {
  float code = floor( vGMat.y * 0.5 + 0.002 ), kind = mod( code, 16.0 ), seed = fitH( vec2( floor( code / 16.0 ) + 1.7, floor( vFitAt * 41.0 ) ) ), wear = gLvWear.x; vec3 an = abs( vGN );
  vec2 q = vFit.xy, dim = vFit.zw; bool flat_ = dim.x > 0.0; if ( ! flat_ ) q = an.y > an.x && an.y > an.z ? vGP.xz : an.x > an.z ? vGP.zy : vGP.xy;
  vec2 w = fwidth( q ); float px = max( max( w.x, w.y ), 1e-5 ); vec2 go = vec2( seed * 7.3, seed * 3.1 ); fitUv = q;
  float e = 1.0; if ( flat_ ) { vec2 d = min( q, dim - q ); e = max( min( d.x, d.y ), 0.0 ); float r = max( min( 0.0045, min( dim.x, dim.y ) * 0.22 ), 1e-5 ), k = clamp( r * 1.6 / px, 0.0, 1.0 ); vec2 s = sign( q * 2.0 - dim ) * ( 1.0 - smoothstep( vec2( 0.0 ), vec2( r ), d ) ); fitN += s * 0.85 * k; }
  float layer = kind < 1.5 || ( kind > 6.5 && kind < 7.5 ) ? 0.0 : kind < 2.5 ? 1.0 : kind < 3.5 ? 2.0 : kind < 4.5 ? 3.0 : kind < 5.5 || ( kind > 8.5 && kind < 9.5 ) ? 4.0 : kind > 9.5 ? 6.0 : 5.0;
  float tile = layer < 0.5 ? 0.85 : layer < 1.5 ? 0.6 : layer < 2.5 ? 0.7 : layer < 3.5 ? 0.34 : layer < 4.5 ? 0.4 : 0.55;
  vec3 s = kind > 0.5 ? texture( gScans, vec3( q / tile + go, layer ) ).rgb : vec3( 0.5 ); vec2 rel = s.xy * 2.0 - 1.0; float t = s.z - 0.5, was = max( dot( diffuseColor.rgb, vec3( 0.3, 0.55, 0.15 ) ), 0.0 );
  if ( layer < 0.5 || layer == 1.0 ) {
    vec3 r = texture( gScans, vec3( q / 0.5 + go.yx, 6.0 ) ).rgb; float big = texture( gScans, vec3( q / 3.1 + go.yx * 1.7, 0.0 ) ).b, rt = r.z - 0.5, deep = 1.0;
    if ( layer < 0.5 ) {
      float en = kind > 6.5 ? 0.45 : 1.0, near = e < 0.2 ? 0.34 * exp( -e / 0.007 ) + 0.13 * exp( -e / 0.035 ) : 0.0, at = wear > 0.0 ? ( 0.06 + 0.3 * wear + ( 0.5 - big ) * 0.34 + near * ( 0.35 + wear ) ) * mix( 1.0, 0.72, 1.0 - en ) : -1.0, soft = 0.022 + min( px * 1.4, 0.2 ), chip = 1.0 - smoothstep( at - soft, at + soft, s.z );
      float rim = smoothstep( 0.075, 0.0, abs( s.z - at - 0.035 ) ) * ( 1.0 - chip ) * step( 0.0, at ); // paint curls and stains where it breaks
      diffuseColor.rgb *= 1.0 + rt * 0.24 + ( big - 0.5 ) * 0.16; diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.47, 0.36 ), rim * 0.7 * en );
      vec3 bare = mix( vec3( 0.1, 0.096, 0.092 ), vec3( 0.115, 0.05, 0.024 ), smoothstep( -0.22, 0.12, rt + ( 0.5 - s.z ) * 0.5 ) ) * ( 1.0 + rt * 1.3 ) * ( 0.45 + 0.9 * sqrt( was ) ); if ( en < 0.9 ) bare *= 0.5;
      diffuseColor.rgb = mix( diffuseColor.rgb, bare, chip ); fitRough = mix( rt * 0.22 + ( big - 0.5 ) * 0.12, 0.42 + rt * 0.2, chip ); fitMetal = -1.0 - chip * 0.0;
      fitN += rel * mix( 0.35, 0.0, chip ) * step( 0.0, at ) + ( r.xy * 2.0 - 1.0 ) * mix( 0.12, 0.9, chip ); float hgt = chip * 0.0011; vec2 dx = dFdx( q ), dy = dFdy( q ); float hx = dFdx( hgt ), hy = dFdy( hgt ), det = dx.x * dy.y - dx.y * dy.x;
      if ( abs( det ) > 1e-12 && px < 0.004 ) fitN += clamp( vec2( hx * dy.y - hy * dx.y, hy * dx.x - hx * dy.x ) / det, -1.2, 1.2 );
    } else {
      float scr = texture( gScans, vec3( q.x * 0.9 + go.x, q.y * 0.06 + go.y, 2.0 ) ).b - 0.5, rust = wear * smoothstep( 0.62 - wear * 0.3, 0.86 - wear * 0.3, 1.0 - big * 0.75 + rt * 0.5 + ( e < 0.1 ? 0.12 * exp( -e / 0.02 ) : 0.0 ) );
      diffuseColor.rgb *= 1.0 + t * 0.34 + scr * 0.2; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.05, 0.026 ) * ( 1.0 + rt * 1.6 ), rust * 0.92 ); fitRough = mix( 0.1 + t * 0.24 + scr * 0.18 + wear * 0.12, 0.5, rust ); fitMetal = rust; fitN += rel * 0.3 + ( r.xy * 2.0 - 1.0 ) * rust * 0.8;
    }
  } else if ( layer < 2.5 ) {
    float worn = flat_ ? wear * exp( -e / 0.012 ) * smoothstep( -0.25, 0.25, t + 0.12 ) : 0.0; diffuseColor.rgb *= 1.0 + t * 0.85; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.29, 0.17 ) * ( 0.55 + t ) * ( 0.5 + sqrt( was ) ), worn * 0.75 ); fitN += rel * 0.55; fitRough = -t * 0.35 - 0.12 + worn * 0.25;
    float cut = texture( gScans, vec3( q * vec2( 0.31, 0.31 ) + go.yx, 5.0 ) ).b; diffuseColor.rgb *= 1.0 - wear * 0.35 * smoothstep( 0.62, 0.8, cut );
  } else if ( layer < 3.5 ) {
    float st = texture( gScans, vec3( q / 1.9 + go, 0.0 ) ).b, fo = texture( gScans, vec3( q / 1.1 + go.yx, 5.0 ) ).b - 0.5; vec2 fn = texture( gScans, vec3( q / 1.1 + go.yx, 5.0 ) ).xy * 2.0 - 1.0; float seen = clamp( 0.004 / px, 0.0, 1.0 );
    diffuseColor.rgb *= 1.0 + t * 0.5 * seen + fo * 0.3; diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.52, 0.42, 0.3 ), wear * ( smoothstep( 0.52, 0.3, st ) * 0.75 + smoothstep( 0.06, 0.0, abs( st - 0.52 ) ) * 0.35 ) ); fitN += rel * 0.5 * seen + fn * 0.9;
  } else if ( kind > 9.5 ) {
    float st = texture( gScans, vec3( q / 1.3 + go, 0.0 ) ).b; vec3 fr = texture( gScans, vec3( q / 0.9 + go.yx, 5.0 ) ).rgb;
    if ( kind < 10.5 ) { diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.75 + t * 1.4 ), vec3( 0.36, 0.27, 0.2 ), smoothstep( 0.06, 0.24, t + ( st - 0.5 ) * 0.3 ) * 0.6 ); fitN += rel * 0.45; fitRough = t * 0.4; }
    else { float rime = smoothstep( 0.55, 0.95, st + ( fr.b - 0.5 ) * 0.6 ) * smoothstep( 0.0, 0.25, was ); diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.8 + t * 0.4 ), vec3( 0.5, 0.56, 0.6 ), rime * 0.4 ); fitN += rel * 0.18 + ( fr.xy * 2.0 - 1.0 ) * 1.1; fitRough = rime * 0.5 + t * 0.1; }
  } else if ( layer < 4.5 ) {
    diffuseColor.rgb *= 1.0 + t * 0.3; float sm = texture( gScans, vec3( q / 1.3 + go, 6.0 ) ).b - 0.5; fitN += rel * ( kind > 8.5 ? 0.05 : 0.35 ); fitRough = kind > 8.5 ? wear * ( 0.12 + sm * 0.3 ) : t * 0.2 + sm * 0.16; if ( flat_ ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2 ) + diffuseColor.rgb * 0.8, wear * 0.5 * exp( -e / 0.004 ) * smoothstep( -0.1, 0.2, t ) );
  } else if ( kind > 0.5 ) {
    fitN += rel * 0.55; diffuseColor.rgb *= 1.0 + t * 0.35; float st = texture( gScans, vec3( q / 1.7 + go, 0.0 ) ).b; diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.66, 0.54, 0.38 ), wear * ( 0.8 * smoothstep( 0.45, 0.25, st ) + 0.5 * smoothstep( 0.05, 0.0, abs( st - 0.47 ) ) + ( flat_ ? 0.5 * exp( -e / 0.012 ) : 0.0 ) ) );
    if ( kind > 7.5 && flat_ && min( dim.x, dim.y ) > 0.05 && an.y + an.z > 0.5 ) { // typed lines: a heading, paragraphs of words, and where they are too small to see, their grey
      bool up = dim.y > dim.x; vec2 p = up ? q : q.yx, D = up ? dim : dim.yx; float row = 0.0085, y = p.y / row, n = floor( y ), rows = D.y / row, m = 0.022, gone = step( 0.86, fitH( vec2( floor( n / 5.0 ), seed ) ) ) + step( 0.9, fitH( vec2( n, seed + 3.0 ) ) ), end = D.x - m - ( mod( n, 5.0 ) > 3.5 ? D.x * 0.4 * fitH( vec2( n, seed ) ) : D.x * 0.06 * fitH( vec2( n, 2.0 ) ) );
      float word = step( 0.17, fitH( vec2( floor( p.x / 0.0052 + fitH( vec2( n, 5.0 ) ) * 3.0 ), n + seed * 91.0 ) ) ), line = smoothstep( 0.22, 0.3, fract( y ) ) * smoothstep( 0.78, 0.7, fract( y ) ), far_ = clamp( 0.0019 / px, 0.0, 1.0 ), ink = mix( 0.28, line * word * mix( 0.75, 1.0, fitH( floor( p / 0.0013 ) ) ), far_ ) * step( m, p.x ) * step( p.x, end ) * step( 3.0, n ) * step( n, rows - 4.0 ) * ( 1.0 - min( gone, 1.0 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03, 0.03, 0.04 ), ink * 0.8 ); }
  }
  if ( ! flat_ ) fitN *= clamp( 0.0022 / px, 0.0, 1.0 ) * clamp( 1.4 - length( fwidth( vGN ) ) * 9.0, 0.0, 1.0 );
}`
let mat: MeshStandardMaterial | undefined
/** What furniture is made of: the material of every sculpted model, with the scans over it where the build has them. */
export function fitMaterial(g: Game): MeshStandardMaterial {
  scans(g); if (mat) return mat; const base = sculptMaterial(), m = mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); m.name = 'furniture'
  m.onBeforeCompile = function (this: any, s: any, r: any) {
    base.onBeforeCompile.call(this, s, r); Object.assign(s.uniforms, FIT)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 gFit; varying vec4 vFit; varying float vFitAt;').replace('#include <begin_vertex>', `#include <begin_vertex>
vFit = gFit;
#ifdef USE_BATCHING
vFitAt = dot( batchingMatrix[ 3 ].xyz, vec3( 0.37, 0.11, 0.73 ) );
#else
vFitAt = dot( modelMatrix[ 3 ].xyz, vec3( 0.37, 0.11, 0.73 ) );
#endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', PARS).replace('#include <color_fragment>', SKIN)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + fitRough, 0.08, 1.0 ); { float w_ = max( length( dFdx( vGP ) ), length( dFdy( vGP ) ) ), bend_ = length( fwidth( vGN ) ); roughnessFactor = max( roughnessFactor, min( 0.86, smoothstep( 0.0004, 0.0055, w_ ) * 0.8 + bend_ * 1.2 ) ); } // a glint smaller than a pixel would burn like a lamp').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - max( fitMetal, 0.0 );')
      
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif ( ! ( dot( normal, normal ) > 0.5 ) ) normal = nonPerturbedNormal = vec3( 0.0, 0.0, 1.0 );').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if ( gFitOn > 0.5 && dot( fitN, fitN ) > 1e-6 ) { vec3 p0 = dFdx( vViewPosition ), p1 = dFdy( vViewPosition ); vec2 u0 = dFdx( fitUv ), u1 = dFdy( fitUv ); vec3 a = cross( p1, normal ), b = cross( normal, p0 ), T = a * u0.x + b * u1.x, B = a * u0.y + b * u1.y; float l = max( dot( T, T ), dot( B, B ) ); if ( l > 1e-24 ) normal = normalize( normal + ( T * fitN.x + B * fitN.y ) * inversesqrt( l ) ); }`)
  }
  m.customProgramCacheKey = () => 'geco-fit'; return m
}
