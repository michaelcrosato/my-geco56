// Runs in the browser for the contact sheets: one scene, one material after the other.
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

let gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, ball: THREE.Mesh, floor: THREE.Mesh, wall: THREE.Mesh
// The engine's film curve and its 'natural' look, so that colours here are the colours of a game.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 x ) {
  const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ), B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  vec3 v = A * ( x * toneMappingExposure * 0.95 ); v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 ); v = clamp( B * v, 0.0, 1.0 );
  float l = dot( v, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), v, 1.08 ), 0.0, 1.0 ); }`)

export async function init({ W, H, env, sun }: any) {
  gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setPixelRatio(1); gl.setSize(W, H); document.body.append(gl.domElement)
  gl.toneMapping = THREE.CustomToneMapping; gl.toneMappingExposure = 1.15; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(46, W / H, 0.1, 100); cam.position.set(0.4, 1.65, 5.2); cam.lookAt(0.1, 0.72, 0)
  const hdr = await new HDRLoader().loadAsync(env ?? '/.cache/src/materials/hdri-kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_1k.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping
  const d = hdr.image.data as Uint16Array; for (let i = 0; i < d.length; i++) d[i] = Math.min(d[i], THREE.DataUtils.toHalfFloat(6))
  scene.environment = new THREE.PMREMGenerator(gl).fromEquirectangular(hdr).texture; scene.environmentIntensity = 0.9; scene.background = new THREE.Color('#8fa6bd')
  const s = new THREE.DirectionalLight('#fff1dc', 3.4); s.position.set(...(sun ?? [-4, 5.5, 3.2]) as [number, number, number]); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.camera.left = -8; s.shadow.camera.right = 8; s.shadow.camera.top = 8; s.shadow.camera.bottom = -8; s.shadow.normalBias = 0.03; scene.add(s)
  floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10).rotateX(-Math.PI / 2)); floor.position.z = 0; floor.receiveShadow = true
  wall = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.6)); wall.position.set(-2.3, 1.3, -2.2); wall.rotation.y = 0.25; wall.castShadow = wall.receiveShadow = true
  ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 96, 48)); ball.position.set(1.25, 0.62, 1.9); ball.castShadow = ball.receiveShadow = true
  scene.add(floor, wall, ball)
}
const load = async (url: string, srgb: boolean) => {
  const b = await (await fetch(url)).blob(), t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as any)
  t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t
}
export async function show(m: any) {
  const T = await Promise.all([load(`${m.dir}/color.webp`, true), load(`${m.dir}/normal.webp`, false), load(`${m.dir}/orm.webp`, false), m.glow ? load(`${m.dir}/glow.webp`, true) : null])
  const make = (u: number, v: number) => {
    const c = (t: THREE.Texture) => { const x = t.clone(); x.repeat.set(u / m.tile, v / m.tile); x.needsUpdate = true; return x }, x = new THREE.MeshStandardMaterial({ map: c(T[0]!), normalMap: c(T[1]!), aoMap: c(T[2]!), roughnessMap: c(T[2]!), metalnessMap: c(T[2]!), metalness: m.metal, roughness: 1, side: THREE.DoubleSide })
    x.normalScale.setScalar(m.bump); if (m.cut) x.alphaTest = m.cut; if (T[3]) { x.emissiveMap = c(T[3]); x.emissive.set('#fff'); x.emissiveIntensity = m.glow } return x
  }
  floor.material = make(14, 10); wall.material = make(4.5, 2.6); ball.material = make(Math.max(m.tile, Math.round(2 * Math.PI * 0.62 / m.tile) * m.tile), Math.PI * 0.62)
  gl.render(scene, cam); const url = gl.domElement.toDataURL('image/png')
  for (const o of [floor, wall, ball]) { const x = o.material as THREE.MeshStandardMaterial; for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) (x as any)[k]?.dispose(); x.dispose() }
  for (const t of T) { (t?.image as any)?.close?.(); t?.dispose() }
  return url
}
