// Runs in the browser for the contact sheets: planets lit by one sun.
import * as THREE from 'three'
let gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, ball: THREE.Mesh, veil: THREE.Mesh, ring: THREE.Mesh
const load = async (url: string, srgb = true) => { const b = await (await fetch(url)).blob(), t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as any); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t }
export async function init({ W, H }: any) {
  gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(W, H); document.body.append(gl.domElement); gl.toneMapping = THREE.ACESFilmicToneMapping; scene = new THREE.Scene(); scene.background = new THREE.Color('#05070d'); cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50); cam.position.set(0, 0.6, 4.6); cam.lookAt(0, 0, 0)
  const s = new THREE.DirectionalLight('#fff6e8', 5); s.position.set(3, 1.6, 2.4); scene.add(s, new THREE.AmbientLight('#8fa8ff', 0.12))
  ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64)); veil = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64)); ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.2, 128, 1)); ring.rotation.x = -1.25; ring.rotation.y = 0.25
  const p = ring.geometry.attributes.position, u = ring.geometry.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.35) / 0.85, 0.5); scene.add(ball, veil, ring)
}
export async function show(m: any) {
  const dir = '/assets/textures/util/', t = await load(dir + (m.name === 'planet_clouds' ? 'planet_ocean' : m.name === 'planet_ring' ? 'planet_gas' : m.name) + '.webp'), x = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); ball.rotation.y = 2.2
  if (m.normal) { x.normalMap = await load(`${dir}${m.name}_normal.webp`, false); x.normalScale.setScalar(1) } if (m.glow) { x.emissiveMap = await load(`${dir}${m.name}_glow.webp`); x.emissive.set('#fff'); x.emissiveIntensity = 2 } if (m.name === 'planet_sun') { x.emissiveMap = t; x.emissive.set('#fff'); x.emissiveIntensity = 1.6 }
  ball.material = x; veil.visible = m.name === 'planet_clouds'; if (veil.visible) veil.material = new THREE.MeshStandardMaterial({ map: await load(dir + 'planet_clouds.webp'), transparent: true }); ring.visible = m.name === 'planet_ring'; if (ring.visible) ring.material = new THREE.MeshStandardMaterial({ map: await load(dir + 'planet_ring.webp'), transparent: true, side: THREE.DoubleSide }); gl.render(scene, cam); return gl.domElement.toDataURL('image/png')
}
