// Runs inside the browser: draws contact sheets of models and moves. Driven by look.mjs.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'

const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.autoClear = false
document.body.style.margin = 0; document.body.append(gl.domElement)
const pm = new THREE.PMREMGenerator(gl), env = pm.fromScene(new RoomEnvironment(), 0.03).texture
const files = new Map(), textures = new Map()
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder)
const url = (p) => 'http://look.local/file' + p.split('/').map(encodeURIComponent).join('/')
const load = (p) => { let f = files.get(p); if (!f) files.set(p, f = loader.loadAsync(url(p)).then((g) => { if (g.scene.getObjectByName('neck_01')) { g.scene.traverse((o) => { if (o.name === 'Head') o.name = 'head' }); for (const a of g.animations) for (const t of a.tracks) t.name = t.name.replace(/^Head\./, 'head.') } return g })); return f }
async function texture(name, meta) {
  const key = name; if (textures.has(key)) return textures.get(key)
  const t = await new THREE.TextureLoader().loadAsync(url(meta.path)); t.flipY = false; t.colorSpace = meta.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; textures.set(key, t); return t
}
// Library materials name their textures in extras, as in the engine.
async function dress(root, tex) {
  const jobs = []
  root.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; for (const m of [o.material].flat()) { const x = m.userData; if (!x || m.__done) continue; m.__done = 1
    const put = (k, slot) => x[k] && tex[x[k]] && jobs.push(texture(x[k], tex[x[k]]).then((t) => { for (const s of slot) m[s] = t; m.needsUpdate = true }))
    put('map', ['map']); put('normalMap', ['normalMap']); put('ormMap', ['roughnessMap', 'metalnessMap', 'aoMap']); put('emissiveMap', ['emissiveMap']) } })
  await Promise.all(jobs)
}
const VIEWS = { front: 0, q: 0.6, side: Math.PI / 2, back: Math.PI, qb: Math.PI - 0.6, left: -Math.PI / 2 }

window.sheet = async (job) => {
  const cols = job.cols ?? 8, [cw, ch] = job.cell ?? [220, 260], rows = Math.ceil(job.cells.length / cols)
  gl.setPixelRatio(1); gl.setSize(cols * cw, rows * ch); gl.setClearColor(new THREE.Color(job.bg ?? '#8f949c'), 1); gl.setScissorTest(false); gl.clear()
  const info = []
  for (let i = 0; i < job.cells.length; i++) {
    const c = { ...job.all, ...job.cells[i] }; if (!c.model) continue
    const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = job.env ?? 0.55
    const sun = new THREE.DirectionalLight('#fff3e0', job.sun ?? 2.6); sun.position.set(2.5, 5, 3.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02
    const holder = new THREE.Group(); let clips = [], main
    for (const p of [c.model].flat()) { const g = await load(p); const s = cloneSkinned(g.scene); await dress(s, job.textures ?? {}); if (!main) { main = s; clips = g.animations } holder.add(s) }
    if (c.lod) holder.traverse((o) => { const m = /_lod(\d)$/.exec(o.name); if (o.isMesh || o.isGroup) { if (m) o.visible = +m[1] === c.lod; else if (o.isMesh) o.visible = !holder.getObjectByName(o.name + '_lod' + c.lod) } })
    else holder.traverse((o) => { if (/_lod\d$/.test(o.name)) o.visible = false })
    if (c.hide) { const re = new RegExp(c.hide); holder.traverse((o) => { if (re.test(o.name)) o.visible = false }) }
    if (c.only) { const re = new RegExp(c.only); holder.traverse((o) => { if (o.isMesh) o.visible = re.test(o.name) }) }
    if (c.scale) holder.scale.setScalar(c.scale)
    if (c.colors) { holder.traverse((o) => { if (!o.isMesh) return; o.material = [o.material].flat().map((m) => { const k = c.colors[m.name] ?? c.colors['*']; if (!k) return m; const n = m.clone(); n.color.set(k); return n }); if (o.material.length === 1) o.material = o.material[0] }) }
    if (c.off) holder.traverse((o) => { if (o.isMesh) { o.material = [o.material].flat().map((m) => { const n = m.clone(); for (const k of c.off) n[k] = null; return n }); if (o.material.length === 1) o.material = o.material[0] } })
    if (c.clay) holder.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: '#bdb6ad', roughness: 0.8, side: THREE.DoubleSide }) })
    if (c.wire) holder.traverse((o) => { if (o.isMesh) { const k = o.clone(); k.material = new THREE.MeshBasicMaterial({ color: '#103050', wireframe: true, transparent: true, opacity: 0.6 }); k.name = 'wire'; if (o.isSkinnedMesh) k.bind(o.skeleton, o.bindMatrix); (o.parent.__w ??= []).push(k) } }), holder.traverse((o) => { for (const k of o.__w?.splice(0) ?? []) o.add(k) })
    if (c.normals) holder.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }) })
    scene.add(holder)
    let mixer, clip
    if (c.clip !== undefined) { const src = c.clipFile ? (await load(c.clipFile)).animations : clips; clip = typeof c.clip === 'string' ? src.find((a) => a.name === c.clip) ?? src[0] : src[c.clip === true ? 0 : c.clip]
      if (clip) for (const s of holder.children) { mixer = new THREE.AnimationMixer(s); mixer.clipAction(clip).play(); mixer.setTime(Math.min(clip.duration - 1e-4, c.f !== undefined ? c.f * clip.duration : c.t ?? 0)) } }
    holder.updateMatrixWorld(true)
    for (const it of c.items ?? []) { const b = holder.getObjectByName(it.bone); if (!b) { info.push(`no bone ${it.bone}`); continue } const g = await load(it.model), s = g.scene.clone(true); await dress(s, job.textures ?? {}); const h = new THREE.Group(); h.position.fromArray(it.pos ?? [0, 0, 0]); if (it.rot?.length === 4) h.quaternion.fromArray(it.rot); else if (it.rot) h.rotation.fromArray(it.rot); if (it.fix) s.applyMatrix4(new THREE.Matrix4().fromArray(it.fix)); h.add(s); b.add(h); const ws = b.getWorldScale(new THREE.Vector3()); h.scale.setScalar((it.scale ?? 1) / ws.x); if (it.axes) h.add(new THREE.AxesHelper(it.axes)) }
    if (c.bones) scene.add(new THREE.SkeletonHelper(holder))
    if (c.ground !== false) { const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: job.floor ?? '#7e838a', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g); const grid = new THREE.GridHelper(20, 20, '#5b6068', '#6d727a'); grid.position.y = 0.002; scene.add(grid) }
    // frame it
    const boxOf = () => { const box = new THREE.Box3(); holder.traverse((o) => { let v = o; for (; v; v = v.parent) if (!v.visible) return; if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)) } else if (o.isMesh) box.expandByObject(o) }); return box }
    if (c.fit) { const b = boxOf(), s = b.getSize(new THREE.Vector3()); c.h = Math.max(s.y, Math.hypot(s.x, s.z) * ch / cw * 0.85) * (c.fit === true ? 1.12 : c.fit); c.at = b.getCenter(new THREE.Vector3()).toArray() }
    const h = c.h ?? 2.2, look = new THREE.Vector3().fromArray(c.at ?? [0, h * 0.45, 0]), yaw = typeof c.view === 'number' ? c.view : VIEWS[c.view ?? 'q'] ?? 0.6, pitch = c.pitch ?? 0.12
    if (c.follow) { const b = holder.getObjectByName(c.follow); if (b) { const p = b.getWorldPosition(new THREE.Vector3()); look.x = p.x; look.z = p.z; if (c.followY) look.y = p.y + (c.offY ?? 0) } }
    const cam = new THREE.PerspectiveCamera(24, cw / ch, 0.05, 400), d = h / 2 / Math.tan(cam.fov / 2 * Math.PI / 180)
    cam.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(look)
    const s = h * 0.9; Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.1, far: h * 8 }); sun.position.multiplyScalar(h / 2).add(look); sun.target.position.copy(look); scene.add(sun, sun.target)
    const rim = new THREE.DirectionalLight('#cfe0ff', 0.9); rim.position.set(-3, 3, -4).add(look); rim.target.position.copy(look); scene.add(rim, rim.target)
    const x = (i % cols) * cw, y = (rows - 1 - Math.floor(i / cols)) * ch
    gl.setViewport(x, y, cw, ch); gl.setScissor(x, y, cw, ch); gl.setScissorTest(true); gl.setClearColor(new THREE.Color(c.bg ?? job.bg ?? '#8f949c'), 1); gl.clear(); gl.render(scene, cam)
    sun.shadow.map?.dispose()
    if (c.report) { const box = boxOf(); info.push({ label: c.label, min: box.min.toArray().map((v) => +v.toFixed(3)), max: box.max.toArray().map((v) => +v.toFixed(3)), dur: clip?.duration }) }
  }
  gl.setScissorTest(false)
  // labels
  const out = document.createElement('canvas'); out.width = cols * cw; out.height = rows * ch; const g = out.getContext('2d'); g.drawImage(gl.domElement, 0, 0)
  g.font = '12px sans-serif'; g.textBaseline = 'top'
  job.cells.forEach((c, i) => { const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; g.strokeStyle = '#0003'; g.strokeRect(x + 0.5, y + 0.5, cw, ch); if (c.label) { const w = g.measureText(c.label).width; g.fillStyle = '#000a'; g.fillRect(x + 2, y + 2, w + 6, 16); g.fillStyle = '#fff'; g.fillText(c.label, x + 5, y + 4) } })
  const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9)), b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  return { img: btoa(s), info }
}
window.forget = () => { files.clear(); textures.clear() }
window.ready = true
