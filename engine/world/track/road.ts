// The road's surface, painted by the shader: grain, wear, lines, kerbs and the start, sharp from any distance.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Material, MeshStandardMaterial, RepeatWrapping, RGBAFormat, ShaderChunk, Vector4 } from 'three'
import { Rng, clamp } from '../../core/math'
import { PATTERNS, type StyleDef } from './style'

/** Smooth noise on an n × n grid that repeats. */
function soft(g: Float32Array, n: number, x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), i0 = i % n, i1 = (i + 1) % n, j0 = (j % n) * n, j1 = ((j + 1) % n) * n, p = g[j0 + i0], q = g[j1 + i0]; return p + (g[j0 + i1] - p) * u + (q + (g[j1 + i1] - q) * u - p - (g[j0 + i1] - p) * u) * v }
/** Four seamless noises in one small picture: soft clouds, fine grain, cells (distance to an edge), blotches. */
let noise: DataTexture | undefined
export function surfaceNoise() {
  if (noise) return noise
  const S = 256, d = new Uint8Array(S * S * 4), r = new Rng('surface'), grid = (n: number) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r.next(); return g }, big = [4, 8, 16, 32, 64], o = big.map(grid), mid = [6, 12, 24], bl = mid.map(grid), C = 9, cx = grid(C), cy = grid(C)
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    let a = 0, w = 0.5, s = 0; for (let e = 0; e < 5; e++) { a += soft(o[e], big[e], x / S * big[e], y / S * big[e]) * w; s += w; w *= 0.55 } let b = 0; for (let e = 0; e < 3; e++) b += soft(bl[e], mid[e], x / S * mid[e], y / S * mid[e]) / (e + 1)
    let d1 = 99, d2 = 99; const px = x / S * C, py = y / S * C, ix = Math.floor(px), iy = Math.floor(py); for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) { const q = ((j + C) % C) * C + (i + C) % C, ex = i + cx[q] - px, ey = j + cy[q] - py, e = ex * ex + ey * ey; if (e < d1) { d2 = d1; d1 = e } else if (e < d2) d2 = e }
    d[k] = clamp((a / s - 0.5) * 1.7 + 0.5) * 255; d[k + 1] = r.next() * 255; d[k + 2] = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 1.6) * 255; d[k + 3] = clamp((b / 1.8333 - 0.5) * 2.4 + 0.5) * 255
  }
  noise = new DataTexture(d, S, S, RGBAFormat); noise.wrapS = noise.wrapT = RepeatWrapping; noise.magFilter = LinearFilter; noise.minFilter = LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.anisotropy = 8; noise.needsUpdate = true; return noise
}

const lin = (c: string) => new Color(c)
/** Material for the road mesh. aRoad: metres across, metres along, half width, kerb (0..1); aWear: place of the racing line across, how hard it bends. */
export function roadMaterial(s: StyleDef, o: { length: number; closed: boolean; grid: number; verge: number; feather: boolean }) {
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 }), id = PATTERNS.indexOf(s.pattern), kerb = s.kerb ?? [s.line ?? '#ffffff', s.line ?? '#ffffff'], edge = s.edge ?? kerb; m.name = 'road'
  const u = {
    rNoise: { value: surfaceNoise() }, rA: { value: lin(s.a) }, rB: { value: lin(s.b) }, rS1: { value: lin(o.feather ? s.soil?.[0] ?? '#5a4c33' : s.side[0]) }, rS2: { value: lin(o.feather ? s.soil?.[1] ?? '#77684a' : s.side[1]) }, rLine: { value: lin(s.line ?? '#ffffff') }, rMid: { value: lin(s.middle ?? '#ffffff') }, rK1: { value: lin(kerb[0]) }, rK2: { value: lin(kerb[1]) }, rE1: { value: lin(edge[0]) }, rE2: { value: lin(edge[1]) },
    /** grain, roughness, wear, glow */ rP: { value: new Vector4(s.grain, s.rough, s.wear, s.glow ?? 0) }, /** length, line strength, middle strength, starting places */ rQ: { value: new Vector4(o.length, s.line ? 1 : 0, s.middle ? 1 : 0, o.closed || o.grid ? o.grid : -1) }, /** verge, melts into a landscape, painted stones along the edge, lava instead of a shoulder */ rV: { value: new Vector4(o.verge, o.feather ? 1 : 0, s.edge ? 1 : 0, s.molten ? 1 : 0) },
  }
  m.userData.road = u
  m.onBeforeCompile = function (this: any, sh: any, r: any) {
    (Material.prototype.onBeforeCompile as any).call(this, sh, r); Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; attribute vec2 aWear; varying vec4 vRoad; varying vec2 vWear;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vWear = aWear;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <color_fragment>', PAINT.replace(/PATTERN/g, String(id))).replace('#include <roughnessmap_fragment>', ShaderChunk.roughnessmap_fragment.replace('float roughnessFactor = roughness;', 'float roughnessFactor = rRough;'))
      .replace('#include <normal_fragment_maps>', /* glsl */`
        if ( rBump != 0.0 ) { vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float dt = dot( sx, r1 ); vec3 gr = sign( dt ) * ( dFdx( rHeight ) * r1 + dFdy( rHeight ) * r2 ) * rBump; float fade = 1.0 / ( 1.0 + length( vViewPosition ) * 0.05 ); normal = normalize( max( abs( dt ), 1e-9 ) * normal - gr * fade ); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += rGlow;')
  }
  m.customProgramCacheKey = () => 'geco-road' + id
  return m
}
const PARS = /* glsl */`
varying vec4 vRoad; varying vec2 vWear; uniform sampler2D rNoise; uniform vec3 rA, rB, rS1, rS2, rLine, rMid, rK1, rK2, rE1, rE2; uniform vec4 rP, rQ, rV;
float band( float x, float c, float w, float aa ) { return 1.0 - smoothstep( w - aa, w + aa, abs( x - c ) ); }
vec3 hueOf( float h ) { return clamp( abs( mod( h * 6.0 + vec3( 0.0, 4.0, 2.0 ), 6.0 ) - 3.0 ) - 1.0, 0.0, 1.0 ); }
`
const PAINT = /* glsl */`
  float ru = vRoad.x, rv = vRoad.y, hw = vRoad.z, au = abs( ru ), aa = fwidth( ru ) * 0.8 + 1e-4, av = fwidth( rv ) * 0.8 + 1e-4; if ( av > 40.0 ) av = 0.05;
  vec2 rp = vec2( ru, rv ); vec4 n0 = texture2D( rNoise, rp * 0.017 ), n1 = texture2D( rNoise, rp * 0.071 + 0.31 ), n2 = texture2D( rNoise, rp * 0.33 ), n3 = texture2D( rNoise, rp * 1.7 );
  float near = 1.0 / ( 1.0 + length( vViewPosition ) * 0.03 ), rHeight = 0.0, rBump = 0.0, rRough = rP.y; vec3 rGlow = vec3( 0.0 ), road = mix( rA, rB, clamp( n0.r * 0.5 + n1.a * 0.6 - 0.05, 0.0, 1.0 ) );
  // ---- the surface itself ----
  #if PATTERN == 0
    road *= 1.0 + ( n3.g - 0.5 ) * rP.x * near + ( n2.r - 0.5 ) * 0.16; float crack = ( 1.0 - smoothstep( 0.0, 0.2, texture2D( rNoise, rp * 0.27 + n1.rg * 0.12 ).b ) ) * smoothstep( 0.7, 0.86, n0.a + n1.r * 0.12 ) * near; road *= 1.0 - crack * 0.24;
    float patchy = smoothstep( 0.64, 0.65, texture2D( rNoise, rp * vec2( 0.021, 0.009 ) + 0.6 ).a ); road = mix( road, road * 0.84, patchy * 0.7 ); rRough -= patchy * 0.08; rHeight = n3.g * 0.35 + n2.r * 0.8; rBump = 0.01;
  #elif PATTERN == 1
    road *= 0.8 + n2.r * 0.4 + ( n3.g - 0.5 ) * rP.x * 0.35 * near; float peb = smoothstep( 0.42, 0.62, texture2D( rNoise, rp * 0.8 ).b ) * smoothstep( 0.5, 0.8, n1.a ); road = mix( road, road * 1.35, peb * 0.5 ); rHeight = n2.r * 1.6 + n3.r * 0.5 + peb * 0.6; rBump = 0.06;
  #elif PATTERN == 2
    float rip = sin( rv * 5.2 + n1.r * 9.0 + ru * 0.7 ) * 0.5 + 0.5; road *= 0.93 + n2.r * 0.12 + ( n3.g - 0.5 ) * rP.x * 0.22 * near; rHeight = rip * 0.5 * smoothstep( 0.35, 0.8, n0.a ) + n2.r + n3.r * 0.3; rBump = 0.05;
  #elif PATTERN == 3
    road *= 0.96 + n2.r * 0.07; rRough += ( n3.g - 0.5 ) * 0.3; float gl = step( 0.985, n3.g ) * near; rGlow += vec3( 0.9, 0.95, 1.0 ) * gl * 0.35; rHeight = n1.r * 1.5 + n2.r; rBump = 0.05;
  #elif PATTERN == 4
    float cr = smoothstep( 0.06, 0.0, texture2D( rNoise, rp * 0.03 + n1.rg * 0.03 ).b ) + 0.6 * smoothstep( 0.05, 0.0, texture2D( rNoise, rp * 0.09 ).b ) * n0.a; road = mix( road * ( 0.72 + n1.r * 0.4 ), vec3( 0.92, 0.97, 1.0 ), clamp( cr, 0.0, 1.0 ) * 0.65 ); float fro = smoothstep( 0.5, 0.8, n0.a + n2.r * 0.25 ); road = mix( road, vec3( 0.93, 0.97, 1.0 ), fro * 0.55 ); rRough = mix( rRough, 0.7, fro ); rHeight = cr * 0.4 + n1.r * 0.3; rBump = 0.02;
  #elif PATTERN == 5
    float pl = rv / 0.42, pid = floor( pl ), pf = fract( pl ), away = smoothstep( 0.3, 1.1, av / 0.42 ); road = mix( rA, rB, mix( fract( sin( pid * 91.7 ) * 437.5 ), 0.5, away ) ) * ( 0.86 + 0.22 * texture2D( rNoise, vec2( ru * 0.05, pid * 0.37 + pf * 0.03 ) ).r ); float gap = mix( smoothstep( 0.05, 0.02, min( pf, 1.0 - pf ) ), 0.07, away ); road *= 1.0 - gap * 0.75; rHeight = -gap * 2.0 * ( 1.0 - away ); rBump = 0.03;
  #elif PATTERN == 6
    vec2 cp = vec2( ru / 0.62, rv / 0.46 ); cp.x += 0.5 * mod( floor( cp.y ), 2.0 ); vec2 ci = floor( cp ), cf = abs( fract( cp ) - 0.5 ); float away = smoothstep( 0.35, 1.2, max( av / 0.46, aa / 0.62 ) ), ch = mix( fract( sin( dot( ci, vec2( 41.3, 289.1 ) ) ) * 7331.7 ), 0.5, away ), edge = max( cf.x, cf.y ) + n2.r * 0.05, stone = mix( 1.0 - smoothstep( 0.42, 0.485, edge ), 0.82, away ); road = mix( rA, rB, ch ) * ( 0.75 + n2.r * 0.4 ); road = mix( road * 0.42, road, stone ); rHeight = stone * ( 1.0 + ch * 0.4 ) + n3.r * 0.2; rBump = 0.055; rRough -= stone * 0.12 * ch;
  #elif PATTERN == 7
    float seg = rv / 6.0, sf = min( fract( seg ), 1.0 - fract( seg ) ) * 6.0; road *= 1.0 - 0.45 * ( 1.0 - smoothstep( 0.02, 0.05, sf ) ); float rib = 1.0 - smoothstep( 0.03, 0.06, abs( au - hw * 0.5 ) ); road *= 1.0 - rib * 0.12; rHeight = smoothstep( 0.0, 0.06, sf ) + rib * 0.4 + smoothstep( 0.0, 0.04, abs( au - hw * 0.5 ) ) * 0.2; rBump = 0.03;
  #elif PATTERN == 8
    vec2 pp = vec2( ru / 2.4, rv / 3.2 ), pi2 = floor( pp ), pf2 = min( fract( pp ), 1.0 - fract( pp ) ) * vec2( 2.4, 3.2 ); float seam = 1.0 - smoothstep( 0.02, 0.05, min( pf2.x, pf2.y ) ), ph = fract( sin( dot( pi2, vec2( 12.9, 78.2 ) ) ) * 43758.5 ); road = mix( rA, rB, ph ) * ( 0.9 + n2.r * 0.15 ); road *= 1.0 - seam * 0.6; rRough += ph * 0.18; rHeight = -seam; rBump = 0.02; rGlow += rLine * step( 0.94, ph ) * band( pf2.x, 0.5, 0.05, 0.02 ) * 0.7;
  #else
    if ( rA.r > 0.9 ) { float t = rv / 26.0 + ru / ( hw * 2.0 ) * 0.9; vec3 hue = hueOf( fract( t - gTime * 0.05 ) ); vec2 tile = min( fract( rp / 1.5 ), 1.0 - fract( rp / 1.5 ) ) * 1.5; float ln = 1.0 - smoothstep( 0.03, 0.03 + aa * 2.0, min( tile.x, tile.y ) ); road = hue * 0.35 + 0.05; rGlow += hue * ( 0.32 + ln * 0.8 + 0.6 * step( 0.965, fract( sin( dot( floor( rp / 1.5 ), vec2( 12.9, 78.2 ) ) ) * 43758.5 + floor( gTime * 2.0 ) * 0.17 ) ) ); }
    else { vec2 gq = min( fract( rp / 2.0 ), 1.0 - fract( rp / 2.0 ) ) * 2.0; float ln = max( 1.0 - smoothstep( 0.015, 0.02 + aa * 2.0, gq.x ), 1.0 - smoothstep( 0.015, 0.02 + av * 2.0, gq.y ) ); road *= 0.8 + n2.r * 0.4; rGlow += rLine * ln * 0.06; rRough += n1.r * 0.12; }
  #endif
  // ---- what tyres did to it ----
  float rx = abs( ru - vWear.x ), ride = au < hw ? ( exp( - pow( ( rx - 0.72 ) / 0.4, 2.0 ) ) * 0.75 + exp( - pow( rx / 2.1, 2.0 ) ) * 0.5 ) * ( 0.5 + 0.5 * n1.r ) * ( 0.8 + 0.4 * texture2D( rNoise, vec2( ru * 0.6, rv * 0.01 ) ).r ) * rP.z * ( 0.6 + min( 0.7, abs( vWear.y ) * 22.0 ) ) : 0.0;
  #if PATTERN == 1 || PATTERN == 2 || PATTERN == 3
    road *= 1.0 - ride * 0.42; rHeight -= ride * 2.2;
  #else
    road *= 1.0 - min( 0.72, ride * 0.75 ); rRough -= ride * 0.14;
  #endif
  // ---- paint ----
  float worn = 0.62 + 0.38 * smoothstep( 0.32, 0.5, n2.r + n1.a * 0.25 ), mk = band( au, hw - 0.42, 0.13, aa ) * rQ.y;
  #if PATTERN == 9 || PATTERN == 8
    float gl2 = exp( - pow( ( au - hw + 0.42 ) / 0.35, 2.0 ) ); road = mix( road, rLine, mk ); rGlow += rLine * ( mk + gl2 * 0.16 ) * rP.w * rQ.y; float md = band( ru, 0.0, 0.07, aa ) * step( 0.45, fract( rv / 7.0 ) ) * rQ.z; rGlow += rMid * md * rP.w * 0.8;
  #else
    road = mix( road, rLine, mk * worn ); rGlow += rLine * mk * rP.w; road = mix( road, rMid, band( ru, 0.0, 0.08, aa ) * smoothstep( 0.0, av / 7.0 + 0.001, fract( rv / 7.0 ) - 0.5 ) * worn * rQ.z );
  #endif
  if ( rQ.w >= 0.0 && au < hw - 0.5 ) {
    if ( rv < 2.4 ) { vec2 ck = vec2( ru / 0.8, rv / 0.8 ); float c = mod( floor( ck.x ) + floor( ck.y ), 2.0 ); road = mix( vec3( 0.03 ), vec3( 0.88 ), c ); rRough = 0.6; }
    float back = rQ.x - rv; if ( back > 2.0 && back < 2.0 + rQ.w * 0.5 * 6.0 ) { float row = floor( ( back - 2.0 ) / 6.0 ), y = back - 2.0 - row * 6.0, side = ru > 0.0 ? 1.0 : -1.0, x = au - hw * 0.45; y -= side > 0.0 ? 3.0 : 0.0; float lead = band( y, 0.6, 0.07, av ) * step( abs( x ), 1.05 ), post = band( abs( x ), 1.0, 0.07, aa ) * step( 0.55, y ) * step( y, 1.7 ); road = mix( road, vec3( 0.9 ), max( lead, post ) * worn ); }
  }
  // ---- kerbs, verge and the ragged edge ----
  float off = au - hw, beyond = smoothstep( - aa, aa, off ), deck = step( vRoad.w, -0.5 ); vec3 verge = mix( rS1, rS2, clamp( n0.a * 0.6 + n1.r * 0.5, 0.0, 1.0 ) ) * ( 0.82 + n2.r * 0.36 ); float kb = vRoad.w > 0.02 ? 1.0 - smoothstep( 0.9 - aa, 0.9 + aa, off ) : 0.0; vec3 kc = mix( rK1, rK2, smoothstep( -av, av, abs( fract( rv / 2.6 ) - 0.5 ) * 2.6 - 0.65 ) ) * ( 0.8 + 0.2 * worn );
  #if PATTERN < 5 || PATTERN == 6
    float rag = off + ( n1.r - 0.5 ) * 1.1 + ( n2.r - 0.5 ) * 0.5; float keep = kb + deck > 0.5 ? beyond : smoothstep( 0.05, 0.35, rag + 0.25 ); road = mix( road, mix( verge, road, 0.35 ), smoothstep( -0.9, 0.1, rag ) * ( 1.0 - kb ) * 0.5 ); beyond = keep;
  #endif
  if ( rV.y > 0.5 && rV.w < 0.5 && kb + deck < 0.5 && ( rV.z < 0.5 || off > 0.62 ) && off + ( n2.r - 0.5 ) * 0.9 + ( n1.r - 0.5 ) * 0.8 > 0.55 ) discard;
  // Painted stones: half a metre wide, so that they are still seen a hundred metres ahead, with a dark foot that sets them off. Far away the two colours would mix to mud, so the light one stays.
  float eb = rV.z * ( 1.0 - kb ) * smoothstep( -0.12 - aa, -0.12 + aa, off ) * ( 1.0 - smoothstep( 0.62 - aa, 0.62 + aa, off ) ), ep = rv / 2.4, far2 = smoothstep( 0.25, 0.9, av / 1.2 ); vec3 ec = mix( rE1, rE2, step( 0.72, fract( ep ) ) * ( 1.0 - far2 ) ) * ( 0.9 + 0.1 * worn ); float joint = 1.0 - ( 1.0 - far2 ) * ( 1.0 - smoothstep( 0.03, 0.05 + av, min( fract( ep * 2.0 ), 1.0 - fract( ep * 2.0 ) ) ) ) * 0.45; ec *= joint;
  float foot = rV.z * ( 1.0 - kb ) * exp( - pow( ( off + 0.32 ) / 0.16, 2.0 ) ) * 0.45; road *= 1.0 - foot;
  road = mix( road, mix( verge, kc, kb ), beyond ); road = mix( road, ec, eb ); rRough = mix( mix( rRough, mix( 0.95, 0.5, kb ), beyond ), 0.6, eb );
  #if PATTERN == 6
    if ( rV.w > 0.5 && deck < 0.5 ) {
      // Lava runs along both edges: plates of crust that drift on something bright, darker towards the road and the bank.
      float reach = rV.x + ( n1.r - 0.5 ) * 1.2 + ( n2.r - 0.5 ) * 0.5; if ( kb < 0.5 && off > reach ) discard;
      vec2 lq = vec2( ru * sign( ru ) * 0.12, rv * 0.075 - gTime * 0.035 ); float plateN = texture2D( rNoise, lq + texture2D( rNoise, lq * 0.4 ).rg * 0.09 ).b, hot = 1.0 - smoothstep( 0.03, 0.34, plateN ), bank = smoothstep( 0.1, 0.8, off - kb * 0.9 ) * ( 1.0 - smoothstep( reach - 0.7, reach - 0.1, off ) );
      float in_ = beyond * ( 1.0 - kb ) * bank; road = mix( road, vec3( 0.05, 0.03, 0.03 ), beyond * ( 1.0 - kb ) ); rGlow += in_ * ( mix( vec3( 1.0, 0.13, 0.01 ), vec3( 1.0, 0.6, 0.14 ), hot * hot ) * ( 0.32 + hot * 2.6 ) ) * ( 0.85 + 0.3 * sin( gTime * 1.4 + n0.a * 12.0 ) );
      rRough = mix( rRough, 0.7, in_ );
    }
  #endif
  // By night the edge throws light back and the road before the driver is lit, as if by lamps.
  float night = 1.0 - smoothstep( 0.5, 2.0, max( gSunColor.r, gSunColor.g ) ), vd = length( vViewPosition ), lamp = night * exp( - vd * 0.016 ); float rim = max( eb, kb * beyond );
  #if PATTERN != 9 && PATTERN != 8
    rim = max( rim, mk * rQ.y * 0.8 ); rGlow += road * ( ( 1.0 - beyond * ( 1.0 - rim ) ) * lamp * 0.32 + rim * night * 0.55 );
  #else
    rGlow += kc * kb * beyond * 0.9;
  #endif
  rBump *= 1.0 - beyond * 0.4;
  diffuseColor.rgb = road;
`
