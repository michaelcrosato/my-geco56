// Draws labelled contact sheets of models, so an agent can see what it is choosing or making.
//   node pipeline/sheets.mjs 'tree_*' 'rock_*'            library models by name (* works); --out sheet  → .cache/sheets/sheet-1.jpg …
//   node pipeline/sheets.mjs --raw 'folder/**.gltf'       source files as they came
//   --pack village                                        everything of one pack
//   --cols 8 --rows 6 --cell 200   --bar false (no 1.8 m person bar)   --lod 1|2   --view front|side|top|back   --wire   --fit shared (all at one scale)   --night
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { browser, closeBrowser } from '../tools/browser.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const MIME = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', json: 'application/json', gltf: 'model/gltf+json', glb: 'model/gltf-binary', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', wasm: 'application/wasm' }

const PAGE = /* html */`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222}</style>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/","meshopt":"/node_modules/meshoptimizer/meshopt_decoder.mjs"}}</script>
<script type="module">
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'meshopt'
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 0.95; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.01, 5000), env = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture
scene.environment = env; scene.environmentIntensity = 0.5
const sun = new THREE.DirectionalLight('#fff2dd', 2.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; scene.add(sun, sun.target)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.35 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)
const bar = new THREE.Group(); { const m = new THREE.MeshBasicMaterial({ color: '#ff3b30' }), b = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 1.7, 4, 8), m), h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), m); b.position.y = 0.9; h.position.y = 1.69; bar.add(b, h); scene.add(bar) }
const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, '#35a0ff'); scene.add(arrow)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader(), textures = new Map()
const tex = (url, srgb) => { let t = textures.get(url); if (!t) { t = tl.loadAsync(url).then((x) => { x.flipY = false; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; x.anisotropy = 4; return x }); textures.set(url, t) } return t }
async function bind(root, catalog) {
  const jobs = [], seen = new Set()
  root.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { if (seen.has(m)) continue; seen.add(m); const x = m.userData, u = (k) => '/assets/' + (catalog['texture:' + x[k]]?.f ?? 'missing/' + x[k])
    if (x.map) jobs.push(tex(u('map'), true).then((t) => { m.map = t }))
    if (x.normalMap) jobs.push(tex(u('normalMap')).then((t) => { m.normalMap = t }))
    if (x.ormMap) jobs.push(tex(u('ormMap')).then((t) => { m.roughnessMap = m.metalnessMap = m.aoMap = t }))
    if (x.emissiveMap) jobs.push(tex(u('emissiveMap'), true).then((t) => { m.emissiveMap = t }))
    if (m.alphaTest > 0) { m.side = THREE.DoubleSide; m.alphaToCoverage = true }
  } }); await Promise.all(jobs)
}
window.sheet = async (items, o) => {
  await MeshoptDecoder.ready
  const cw = o.cell, ch = o.cell + 26, rows = Math.ceil(items.length / o.cols), out = document.createElement('canvas'), c = out.getContext('2d'); out.width = o.cols * cw; out.height = rows * ch
  gl.setSize(cw, o.cell, false); gl.setPixelRatio(1); gl.setClearColor(o.night ? '#1b2230' : '#aeb6bd'); c.fillStyle = '#20242a'; c.fillRect(0, 0, out.width, out.height); c.textBaseline = 'top'
  if (o.night) { sun.intensity = 0.15; scene.environmentIntensity = 0.08 }
  const errors = []; let shared = 0
  const models = []
  for (const it of items) { try { const g = await loader.loadAsync(encodeURI(it.url).replace(/#/g, '%23')); if (it.bind) await bind(g.scene, o.catalog); models.push(g.scene) } catch (e) { errors.push(it.name + ': ' + (e.message ?? e)); models.push(null) } }
  const prepare = (root) => {
    const lods = new Map(); root.traverse((n) => { const m = /^(.*)_lod(\\d)$/.exec(n.name); if (m && n.isMesh) { n.visible = false; (lods.get(m[1]) ?? lods.set(m[1], []).get(m[1]))[+m[2]] = n } })
    let tris = 0, calls = 0
    root.traverse((n) => { if (!n.isMesh || /_lod\\d$/.test(n.name)) return; const l = lods.get(n.name)?.filter(Boolean); if (o.lod && l?.length) n.geometry = (lods.get(n.name)[o.lod] ?? l[l.length - 1]).geometry; n.castShadow = n.receiveShadow = true; tris += (n.geometry.index?.count ?? n.geometry.attributes.position.count) / 3; calls += Array.isArray(n.material) ? n.material.length : 1; if (o.wire) n.material = new THREE.MeshNormalMaterial({ wireframe: true }) })
    const box = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse((n) => { if (n.isMesh && n.visible) box.union(new THREE.Box3().setFromObject(n, true)) })
    return { tris, calls, box }
  }
  const info = models.map((m) => m && prepare(m)); if (o.fit === 'shared') for (const i of info) if (i) shared = Math.max(shared, i.box.getSize(new THREE.Vector3()).length() / 2)
  const dirs = { iso: [0.62, 0.42, 1], front: [0, 0.05, 1], side: [1, 0.05, 0.0001], back: [-0.5, 0.35, -1], top: [0.0001, 1, 0.001] }
  for (let i = 0; i < items.length; i++) {
    const x = (i % o.cols) * cw, y = Math.floor(i / o.cols) * ch, m = models[i]
    c.fillStyle = '#e8edf2'; c.font = '11px ui-monospace, monospace'
    if (!m) { c.fillStyle = '#ff8080'; c.fillText(items[i].name, x + 4, y + o.cell + 2, cw - 6); c.fillText('failed to load', x + 4, y + 60); continue }
    const { box, tris, calls } = info[i], size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), person = o.bar && size.y > 0.02
    scene.add(m); bar.visible = person; bar.position.set(box.min.x - Math.max(0.25, size.x * 0.06), Math.max(0, items[i].tile ? 0 : 0), mid.z)
    const view = box.clone(); if (person && Math.max(size.x, size.y, size.z) > 0.45) view.union(new THREE.Box3().setFromObject(bar)); else bar.visible = false
    const vs = view.getSize(new THREE.Vector3()), vm = view.getCenter(new THREE.Vector3()), r = shared || vs.length() / 2 || 1, d = new THREE.Vector3(...dirs[o.view]).normalize()
    cam.position.copy(vm).addScaledVector(d, r / Math.sin(12 * Math.PI / 180) * (o.zoom ?? 0.93)); cam.near = r / 50; cam.far = r * 40; cam.updateProjectionMatrix(); cam.lookAt(vm)
    sun.position.copy(vm).add(new THREE.Vector3(0.7, 1.5, 0.9).multiplyScalar(r * 2)); sun.target.position.copy(vm); const s = sun.shadow.camera; s.left = s.bottom = -r * 1.4; s.right = s.top = r * 1.4; s.near = r * 0.1; s.far = r * 8; s.updateProjectionMatrix(); sun.shadow.normalBias = r * 0.004
    ground.position.set(vm.x, Math.min(0, 0), vm.z); ground.scale.setScalar(r * 8); ground.visible = box.min.y > -0.5 * size.y - 0.05
    arrow.position.set(mid.x, 0.001, box.max.z); arrow.setLength(r * 0.22, r * 0.1, r * 0.07); arrow.visible = o.view !== 'top' || true
    gl.render(scene, cam); c.drawImage(gl.domElement, x, y); scene.remove(m)
    c.fillStyle = '#e8edf2'; c.fillText(items[i].name, x + 4, y + o.cell + 2, cw - 6); c.fillStyle = '#93a0ad'; c.font = '10px ui-monospace, monospace'
    const f = (v) => v >= 10 ? v.toFixed(1) : v.toFixed(2); c.fillText(f(size.x) + '×' + f(size.y) + '×' + f(size.z) + ' m  ' + Math.round(tris) + 't ' + calls + 'c  y' + f(box.min.y) + (items[i].note ? ' ' + items[i].note : ''), x + 4, y + o.cell + 14, cw - 6)
    c.strokeStyle = '#20242a'; c.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1)
    m.traverse((n) => { if (n.isMesh) n.geometry.dispose() })
  }
  return { image: out.toDataURL('image/jpeg', 0.9), errors }
}
window.ready = true
</script>`

/** Serves the project's own files to the page, on this machine only. */
export async function serve() {
  const server = http.createServer((q, r) => {
    const url = decodeURIComponent(new URL(q.url, 'http://x').pathname)
    if (url === '/sheet') { r.setHeader('content-type', 'text/html'); return r.end(PAGE) }
    const file = path.join(ROOT, url); if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { r.statusCode = 404; return r.end() }
    r.setHeader('content-type', MIME[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream'); fs.createReadStream(file).pipe(r)
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}
export function readCatalogs() {
  const dir = path.join(ROOT, 'assets', 'catalog'), all = {}
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')) : []) Object.assign(all, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).assets)
  return all
}
/** Draws items ({ name, url, bind }) onto as many sheets as needed and returns the files. */
export async function drawSheets(items, name, o = {}) {
  const opt = { cols: 8, rows: 6, cell: 200, bar: true, view: 'iso', ...o }, catalog = readCatalogs(), textures = Object.fromEntries(Object.entries(catalog).filter(([k]) => k.startsWith('texture:')).map(([k, m]) => [k, { f: m.f }]))
  const s = await serve(), b = await browser(), page = await b.newPage(), dir = path.join(ROOT, '.cache', 'sheets'), files = []; fs.mkdirSync(dir, { recursive: true })
  page.on('pageerror', (e) => console.log('page error', e.message))
  await page.goto(`${s.url}/sheet`); await page.waitForFunction(() => window.ready)
  const per = opt.cols * opt.rows
  for (let i = 0, n = 1; i < items.length; i += per, n++) {
    const r = await page.evaluate(([list, x]) => window.sheet(list, x), [items.slice(i, i + per), { ...opt, catalog: textures }]), f = path.join(dir, `${name}${items.length > per ? '-' + n : ''}.jpg`)
    fs.writeFileSync(f, Buffer.from(r.image.split(',')[1], 'base64')); files.push(f); for (const e of r.errors) console.log('ERR', e)
  }
  await page.close(); s.close(); return files
}

if (process.argv[1] === import.meta.filename) {
  const flags = {}, args = []; for (let i = 2, a = process.argv; i < a.length; i++) { if (a[i].startsWith('--')) { const k = a[i].slice(2); flags[k] = a[i + 1] && !a[i + 1].startsWith('--') && !['raw', 'wire', 'night'].includes(k) ? a[++i] : true } else args.push(a[i]) }
  let items
  if (flags.raw) items = args.flatMap((p) => fs.globSync(p, { cwd: ROOT })).filter((f) => /\.gl(b|tf)$/.test(f)).sort(new Intl.Collator('en', { numeric: true }).compare).map((f) => ({ name: path.basename(f).replace(/\.gl(b|tf)$/, ''), url: '/' + path.relative(ROOT, path.resolve(ROOT, f)) }))
  else { const cat = readCatalogs(), re = args.map((p) => new RegExp('^' + p.replace(/\*/g, '.*') + '$')); items = Object.entries(cat).filter(([k, m]) => k.startsWith('model:') && (flags.pack ? m.f.startsWith(`models/${flags.pack}/`) && (!re.length || re.some((r) => r.test(k.slice(6)))) : re.some((r) => r.test(k.slice(6))))).map(([k, m]) => ({ name: k.slice(6), url: '/assets/' + m.f, bind: true, note: [m.col, m.role, m.mount, m.parts && 'parts:' + m.parts.join(',')].filter(Boolean).join(' ') })).sort((a, b) => new Intl.Collator('en', { numeric: true }).compare(a.name, b.name)) }
  const num = (k) => flags[k] === undefined ? {} : { [k]: +flags[k] }
  for (const f of await drawSheets(items, flags.out ?? 'sheet', { ...num('cols'), ...num('rows'), ...num('cell'), ...num('lod'), ...num('zoom'), bar: flags.bar !== 'false', wire: !!flags.wire, night: !!flags.night, view: flags.view ?? 'iso', fit: flags.fit })) console.log(f)
  console.log(items.length, 'models'); await closeBrowser()
}
