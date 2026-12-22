// Runs in the browser for the contact sheets: three balls on a floor in each environment, with its sun, and the picture behind them.
import * as THREE from 'three'

const FILM = `vec3 film( vec3 x ) { const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ), B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  vec3 v = A * ( x * 0.95 ); v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 ); v = clamp( B * v, 0.0, 1.0 ); float l = dot( v, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), v, 1.08 ), 0.0, 1.0 ); }`
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM + 'vec3 CustomToneMapping( vec3 x ) { return film( x * toneMappingExposure ); }')
let gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, sky: THREE.Mesh, floor: THREE.Mesh, balls: THREE.Mesh[] = []
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

/** Unpacks an environment picture into light, ready for PMREMGenerator.fromEquirectangular. */
function unpack(tex: THREE.Texture, hdr: number[]) {
  const im = tex.image as any, t = new THREE.WebGLRenderTarget(im.width, im.height, { type: THREE.HalfFloatType, depthBuffer: false })
  quad.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: tex }, h: { value: new THREE.Vector2(...hdr as [number, number]) } }, vertexShader: 'out vec2 q; void main() { q = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform sampler2D t; uniform vec2 h; in vec2 q; out vec4 o; void main() { o = vec4( ( exp2( textureLod( t, vec2( q.x, 1.0 - q.y ), 0.0 ).rgb * h.x ) - 1.0 ) * h.y, 1.0 ); }' })
  const tm = gl.toneMapping; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(t); gl.render(quad, flat); gl.setRenderTarget(null); gl.toneMapping = tm; t.texture.mapping = THREE.EquirectangularReflectionMapping; t.texture.wrapS = THREE.RepeatWrapping; return t
}
const load = async (url: string, srgb = false) => { const b = await (await fetch(url)).blob(), t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as any); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t }

export async function init({ W, H, ground }: any) {
  gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setPixelRatio(1); gl.setSize(W, H); document.body.append(gl.domElement); gl.toneMapping = THREE.CustomToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(62, W / H, 0.1, 200)
  sun = new THREE.DirectionalLight('#fff', 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 40 }); sun.shadow.normalBias = 0.03; scene.add(sun, sun.target)
  sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, h: { value: new THREE.Vector2() }, e: { value: 1 } }, vertexShader: 'out vec3 d; void main() { d = position; gl_Position = ( projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ) ).xyww; }', fragmentShader: `uniform sampler2D t; uniform vec2 h; uniform float e; in vec3 d; out vec4 o; ${FILM} void main() { vec3 n = normalize( d ); vec2 q = vec2( atan( n.z, n.x ) * 0.15915494 + 0.5, 0.5 - asin( clamp( n.y, -1.0, 1.0 ) ) * 0.31830989 ); vec3 c = ( exp2( textureLod( t, q, 0.0 ).rgb * h.x ) - 1.0 ) * h.y; c = film( c * e ); o = vec4( mix( c * 12.92, 1.055 * pow( c, vec3( 0.41666 ) ) - 0.055, step( 0.0031308, c ) ), 1.0 ); }` })); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky)
  const [c, n, o] = ground ? await Promise.all([load(ground + '/color.webp', true), load(ground + '/normal.webp'), load(ground + '/orm.webp')]) : []; for (const t of [c, n, o]) t?.repeat.set(4, 4)
  floor = new THREE.Mesh(new THREE.CircleGeometry(5, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial(c ? { map: c, normalMap: n, roughnessMap: o, aoMap: o, roughness: 1 } : { color: '#8a8a86', roughness: 0.9 })); floor.receiveShadow = true; scene.add(floor)
  balls = [{ color: '#fff', metalness: 1, roughness: 0.04 }, { color: '#d8d4cc', roughness: 0.85 }, { color: '#c02818', roughness: 0.28 }].map((m, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 64, 32), new THREE.MeshStandardMaterial(m)); b.position.set((i - 1) * 1.4, 0.6, 0); b.castShadow = b.receiveShadow = true; return b }); scene.add(...balls)
}
export async function show(m: any) {
  const packed = await load(m.url), lit = unpack(packed, m.hdr), pm = new THREE.PMREMGenerator(gl), env = pm.fromEquirectangular(lit.texture), back = m.back ? await load(m.back) : packed
  scene.environment = env.texture; const S = (sky.material as THREE.ShaderMaterial).uniforms; S.t.value = back; S.h.value.set(...(m.backHdr ?? m.hdr))
  sun.position.set(...m.sunDir as [number, number, number]).multiplyScalar(15); sun.color.setRGB(...m.sunColor as [number, number, number]); sun.intensity = m.sunPower
  // Look so that the sun stands half to the left behind the balls, then away from it.
  const yaw = Math.atan2(m.sunDir[0], m.sunDir[2]), out = []
  // Exposure the way the engine adapts: half way towards an even brightness.
  const y = m.sky.map((v: number, i: number) => 0.55 * v + 0.45 * (m.ground[i] * 0.4 + m.sunPower * m.sunColor[i] * Math.max(0.1, m.sunDir[1]) * 0.1)), l = 0.25 * y[0] + 0.65 * y[1] + 0.1 * y[2], ex = 1 + (Math.min(3.2, Math.max(0.35, 0.24 / l)) - 1) * 0.5; gl.toneMappingExposure = ex; S.e.value = ex
  for (const a of [0.45, Math.PI + 0.5]) { const d = new THREE.Vector3(Math.sin(yaw + a), 0, Math.cos(yaw + a)); cam.position.copy(d).multiplyScalar(-4.4).setY(1.5); balls.forEach((b, i) => b.position.set(d.z * (i - 1) * -1.45, 0.6, d.x * (i - 1) * 1.45)); cam.lookAt(0, 1.05, 0); gl.render(scene, cam); out.push(gl.domElement.toDataURL('image/png')) }
  env.dispose(); lit.dispose(); pm.dispose(); for (const t of new Set([packed, back])) { (t.image as any).close(); t.dispose() } return out
}
