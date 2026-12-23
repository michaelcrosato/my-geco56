// Trees far away as one flat picture each: every shape is photographed from six sides while loading, colours and slopes apart,
// so that the picture takes the light, haze and snow of the moment like the tree itself.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, NoBlending, OrthographicCamera, Scene, ShaderChunk, ShaderMaterial, WebGLRenderTarget, type Texture } from 'three'
import type { Game } from '../game'
import { GLOBALS, ownPaint } from '../render/chunks'
import type { CrowdPart } from './crowd'

const SIDES = 6, scene = new Scene(), cam = new OrthographicCamera(), old = new Color()
const shot = (slopes: boolean) => new ShaderMaterial({ side: DoubleSide, blending: NoBlending, vertexColors: true, uniforms: { tMap: { value: null }, uCut: { value: 0 }, uRight: { value: null }, uOut: { value: null } },
  vertexShader: 'varying vec2 vT; varying vec3 vC; varying vec3 vN; void main() { vT = uv; vC = color.rgb; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `uniform sampler2D tMap; uniform float uCut; uniform vec3 uRight, uOut; varying vec2 vT; varying vec3 vC; varying vec3 vN; void main() { vec4 t = texture2D( tMap, vT ); if ( uCut > 0.0 && t.a * 1.35 < uCut ) discard; ${slopes ? 'vec3 n = normalize( vN ); if ( uCut <= 0.0 && dot( n, uOut ) < 0.0 ) n = - n; gl_FragColor = vec4( vec3( dot( n, uRight ), n.y, dot( n, uOut ) ) * 0.5 + 0.5, uCut > 0.0 ? 1.0 : 0.0 );' : 'gl_FragColor = vec4( sqrt( t.rgb * vC ), 1.0 );'} }` })
/** From afar a crown lets light through as a whole. */
const ShaderLight = ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float w = saturate( dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 ); dotNL = mix( dotNL, w * w, 0.6 ); dotNL += pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 ) * 0.4; vec3 irradiance = dotNL * directLight.color;')
interface Flat { color: Texture; slope: Texture; targets: WebGLRenderTarget[]; part: CrowdPart }
const known = new Map<string, Flat>()

/** The part a crowd draws for the farthest copies of a tree. */
export function flatPicture(g: Game, name: string, parts: CrowdPart[]): CrowdPart {
  const had = known.get(name); if (had) return { geo: had.part.geo.clone(), material: had.part.material }
  let R = 0.5, hi = 1; for (const p of parts) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i++) { R = Math.max(R, Math.hypot(a.getX(i), a.getZ(i))); hi = Math.max(hi, a.getY(i)) } }
  const low = g.render.quality.name === 'low', H = low ? 128 : 256, W = Math.max(16, Math.min(H * 1.5, Math.round(H * 2 * R / hi / 16) * 16)), gl = g.render.gl
  const target = () => new WebGLRenderTarget(W * SIDES, H, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: true, samples: 0 }), targets = [target(), target()], was = gl.getRenderTarget(), auto = gl.autoClear, alpha = gl.getClearAlpha(); gl.getClearColor(old)
  const tone = new Color(0.3, 0.33, 0.22); gl.autoClear = false
  const flats = parts.map((p) => { const m = p.material as any; return { geo: p.geo, map: m.map, cut: m.userData.leaf ? 0.4 : 0 } })
  targets.forEach((t, k) => {
    const m = shot(k === 1), meshes = flats.map((f) => { const s = m.clone(); s.uniforms.tMap.value = f.map; s.uniforms.uCut.value = f.cut; const x = new Mesh(f.geo, s); x.frustumCulled = false; scene.add(x); return x })
    t.viewport.set(0, 0, W * SIDES, H); t.scissorTest = false; gl.setRenderTarget(t); gl.setClearColor(k ? new Color(0.5, 0.75, 0.75) : tone, 0); gl.clear(true, true, false)
    for (let i = 0; i < SIDES; i++) {
      const a = i / SIDES * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); cam.left = -R; cam.right = R; cam.top = hi; cam.bottom = 0; cam.near = 0; cam.far = 200; cam.position.set(x * 100, 0, z * 100); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
      for (const y of meshes) { const u = (y.material as ShaderMaterial).uniforms; u.uRight.value = [z, 0, -x]; u.uOut.value = [x, 0, z] } t.viewport.set(i * W, 0, W, H); t.scissor.set(i * W, 0, W, H); t.scissorTest = true; gl.setRenderTarget(t)
      const mips = t.texture.generateMipmaps; t.texture.generateMipmaps = mips && i === SIDES - 1; gl.render(scene, cam); t.texture.generateMipmaps = mips
    }
    for (const y of meshes) { scene.remove(y); (y.material as ShaderMaterial).dispose() } m.dispose()
  }); gl.setRenderTarget(was); gl.setClearColor(old, alpha); gl.autoClear = auto
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array([-R, 0, 0, R, 0, 0, R, hi, 0, -R, hi, 0]), 3)); geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); geo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeBoundingSphere(); geo.computeBoundingBox()
  const part = { geo, material: picture(targets[0].texture, targets[1].texture, g.render.quality.msaa > 0, W * SIDES) }; known.set(name, { color: targets[0].texture, slope: targets[1].texture, targets, part }); return { geo: geo.clone(), material: part.material }
}
function picture(color: Texture, slope: Texture, fine: boolean, wide: number) {
  const m = new MeshLambertMaterial({ side: DoubleSide, alphaTest: fine ? 0 : 0.4 }), uniforms = { tFlat: { value: color }, tSlope: { value: slope }, uWide: { value: wide } }; m.name = 'far tree'; m.alphaToCoverage = fine; m.userData.leaf = true
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, uniforms, ownPaint(m))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlat; varying vec3 vRight, vOut;').replace('#include <begin_vertex>', /* glsl */`vec3 transformed = position;
      { mat4 im = modelMatrix;
      #ifdef USE_INSTANCING
        im = im * instanceMatrix;
      #endif
        vec3 to = cameraPosition - im[ 3 ].xyz; to.y = 0.0; to = normalize( to + vec3( 1e-4, 0.0, 0.0 ) ); vec3 ax = normalize( im[ 0 ].xyz ), az = normalize( im[ 2 ].xyz ); float a = atan( dot( to, ax ), dot( to, az ) ) / 6.2831853 * ${SIDES}.0, i = mod( floor( a + 0.5 ), ${SIDES}.0 );
        vFlat = vec2( ( i + clamp( uv.x, 0.004, 0.996 ) ) / ${SIDES}.0, uv.y ); float b = atan( dot( to, ax ), dot( to, az ) ); transformed = vec3( cos( b ), 0.0, - sin( b ) ) * position.x + vec3( 0.0, position.y, 0.0 ); vOut = to; vRight = vec3( to.z, 0.0, - to.x ); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlat; varying vec3 vRight, vOut; uniform sampler2D tFlat, tSlope; uniform float uWide; float flatLeaf;').replace('#include <map_fragment>', /* glsl */`{ vec4 t = texture2D( tFlat, vFlat ); vec2 q = vec2( dFdx( vFlat.x ), dFdy( vFlat.x ) ) * uWide; float lod = max( 0.0, 0.5 * log2( max( dot( q, q ), 1e-6 ) ) ), a = t.a * ( 1.0 + lod * 0.3 );
        #ifdef ALPHA_TO_COVERAGE
          a = clamp( ( a - 0.4 ) / max( fwidth( a ), 0.05 ) + 0.5, 0.0, 1.0 ); if ( a < 0.02 ) discard;
        #endif
        diffuseColor *= vec4( t.rgb * t.rgb, a ); }`)
      .replace('float faceDirection', 'float unusedFace').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec4 sl = texture2D( tSlope, vFlat ); vec3 wn = sl.xyz * 2.0 - 1.0; vec3 normal = normalize( ( viewMatrix * vec4( vRight * wn.x + vec3( 0.0, wn.y, 0.0 ) + vOut * wn.z, 0.0 ) ).xyz ), nonPerturbedNormal = normal;')
      .replace('#include <lights_lambert_pars_fragment>', ShaderLight)
  }
  m.customProgramCacheKey = () => 'geco-far' + fine; return m
}
/** @internal frees the pictures of a scene */
export function dropPictures() { for (const f of known.values()) { for (const t of f.targets) t.dispose(); (f.part.material as any).dispose(); f.part.geo.dispose() } known.clear() }
