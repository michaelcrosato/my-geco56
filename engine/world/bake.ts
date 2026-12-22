// Pictures painted by the graphics card while loading: noise, ground textures, leaves. They cost no bytes in the file.
import { BufferGeometry, ClampToEdgeWrapping, Float32BufferAttribute, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, WebGLArrayRenderTarget, WebGLRenderTarget, type Texture, type TextureDataType } from 'three'
import type { Game } from '../game'

const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new Scene()
const tri = new BufferGeometry(); tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const quad = new Mesh(tri); quad.frustumCulled = false; scene.add(quad)
const VERT = /* glsl */`out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`

/** Tiling noise in GLSL. The period p must be a whole number of cells. */
export const NOISE_GLSL = /* glsl */`
uint ghash( uvec2 q ) { q *= uvec2( 1597334673u, 3812015801u ); uint n = ( q.x ^ q.y ) * 1597334673u; n ^= n >> 15; n *= 2246822519u; return n ^ ( n >> 13 ); }
vec2 h2( vec2 c ) { uint n = ghash( uvec2( ivec2( c ) + 4096 ) ); return vec2( n & 0xffffu, n >> 16 ) / 65535.0; }
float h1( vec2 c ) { return h2( c ).x; }
vec2 wrap( vec2 c, float p ) { return mod( c, p ); }
float gnoise( vec2 x, float p ) { vec2 i = floor( x ), f = x - i, u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  #define GG( o ) dot( normalize( h2( wrap( i + o, p ) ) * 2.0 - 0.9999 ), f - o )
  return mix( mix( GG( vec2( 0, 0 ) ), GG( vec2( 1, 0 ) ), u.x ), mix( GG( vec2( 0, 1 ) ), GG( vec2( 1, 1 ) ), u.x ), u.y ) * 1.4; }
float gfbm( vec2 x, float p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < n; i ++ ) { s += a * gnoise( x + float( i ) * 17.0, p ); x *= 2.0; p *= 2.0; a *= 0.5; } return s; }
/* distance to the nearest and second nearest point, and the id of the nearest */
vec4 cells( vec2 x, float p, float jitter ) { vec2 i = floor( x ), f = x - i; float a = 9.0, b = 9.0; vec2 id = vec2( 0.0 );
  for ( int y = -1; y <= 1; y ++ ) for ( int k = -1; k <= 1; k ++ ) { vec2 o = vec2( k, y ), c = wrap( i + o, p ), r = o + 0.5 + ( h2( c ) - 0.5 ) * jitter - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; id = c; } else if ( d < b ) b = d; }
  return vec4( sqrt( a ), sqrt( b ), id ); }
`
const make = (frag: string, uniforms: Record<string, any>) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv; out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false, blending: NoBlending })
export interface BakeSpec { frag: string; uniforms?: Record<string, any>; w: number; h?: number; type?: TextureDataType; repeat?: boolean; mips?: boolean; aniso?: number }
/** Runs a fragment shader once into a texture. */
export function bake(g: Game, s: BakeSpec): Texture {
  const t = new WebGLRenderTarget(s.w, s.h ?? s.w, opts(s)); paint(g, make(s.frag, s.uniforms ?? {}), t); t.texture.userData.target = t; return t.texture
}
/** Runs a fragment shader once for each layer of an array texture. uLayer says which. */
export function bakeArray(g: Game, s: BakeSpec & { layers: number; each?: (i: number, u: Record<string, { value: any }>) => void }): Texture {
  const t = new WebGLArrayRenderTarget(s.w, s.h ?? s.w, s.layers, opts(s)), u = { ...s.uniforms, uLayer: { value: 0 } } as Record<string, any>, m = make(s.frag, u)
  t.texture.mipmapsAutoUpdate = false
  for (let i = 0; i < s.layers; i++) { u.uLayer.value = i; s.each?.(i, u); if (i === s.layers - 1) t.texture.mipmapsAutoUpdate = true; paint(g, m, t, i, i === s.layers - 1) }
  t.texture.userData.target = t; return t.texture
}
const opts = (s: BakeSpec) => ({ type: s.type ?? UnsignedByteType, format: RGBAFormat, depthBuffer: false, wrapS: s.repeat ? RepeatWrapping : ClampToEdgeWrapping, wrapT: s.repeat ? RepeatWrapping : ClampToEdgeWrapping, magFilter: LinearFilter, minFilter: s.mips ? LinearMipmapLinearFilter : LinearFilter, generateMipmaps: !!s.mips, anisotropy: s.aniso ?? 1 }) as any
function paint(g: Game, m: ShaderMaterial, t: WebGLRenderTarget, layer = 0, last = true) {
  const gl = g.render.gl, was = gl.getRenderTarget(), auto = gl.autoClear; quad.material = m; gl.autoClear = false
  gl.setRenderTarget(t, layer); gl.render(scene, cam); gl.setRenderTarget(was); gl.autoClear = auto; if (last) m.dispose()
}
/** A fragment shader that runs again and again into targets of its caller. */
export class Pass {
  private m: ShaderMaterial; readonly uniforms: Record<string, { value: any }>
  constructor(readonly g: Game, frag: string, uniforms: Record<string, { value: any }>) { this.m = make(frag, uniforms); this.uniforms = this.m.uniforms = uniforms }
  run(to: WebGLRenderTarget) { paint(this.g, this.m, to, 0, false) }
  dispose() { this.m.dispose() }
}
export const freeTexture = (t?: Texture | null) => { if (!t) return; (t.userData.target as WebGLRenderTarget | undefined)?.dispose(); t.dispose() }

let shared: Texture | undefined
/** Four tiling noises in one picture: soft blotches, fine blotches, cells, grain. */
export function worldNoise(g: Game): Texture {
  return shared ??= bake(g, { w: 256, repeat: true, mips: true, aniso: 4, frag: NOISE_GLSL + /* glsl */`
void main() { vec2 x = vUv; float a = gfbm( x * 4.0, 4.0, 5 ), b = gfbm( x * 16.0 + 3.0, 16.0, 4 ); vec4 c = cells( x * 8.0 + vec2( gfbm( x * 8.0, 8.0, 3 ), gfbm( x * 8.0 + 9.0, 8.0, 3 ) ) * 0.6, 8.0, 0.9 );
  o = vec4( clamp( a * 0.95 + 0.5, 0.0, 1.0 ), clamp( b * 0.95 + 0.5, 0.0, 1.0 ), clamp( c.y - c.x, 0.0, 1.0 ), h1( floor( x * 256.0 ) + 7.0 ) ); }` })
}
/** Weather on things with materials of their own: snow settles on what faces up, rain darkens. For fragment shaders that have the air's uniforms. */
export const COVER_GLSL = /* glsl */`
vec3 covered( vec3 c, float up, float grain ) {
  if ( gCover.x + gCover.y <= 0.0 ) return c; float s = smoothstep( 0.0, 0.28, up * 1.5 - 1.32 + gCover.x * 1.05 + ( grain - 0.5 ) * 0.7 ) * smoothstep( 0.0, 0.12, gCover.x );
  c *= mix( vec3( 1.0 ), mix( vec3( 0.62 ), sqrt( max( c, vec3( 0.0 ) ) ), 0.35 ), gCover.y ); return mix( c, vec3( 0.84, 0.89, 0.96 ) * ( 0.82 + 0.25 * grain ), s );
}`
