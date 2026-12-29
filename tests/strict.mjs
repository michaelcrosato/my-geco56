// The renderer by itself, in Node, on the strict card that draws nothing (tools/blind.js): no browser and no game, so a test takes some milliseconds. What a real card would refuse, it says.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { ROOT } from '../tools/build.mjs'
import { mistake } from '../tools/wgsl.mjs'

/** As much of a page as the renderer looks at. */
class Canvas { width = 320; height = 180; style = {}; getContext(kind) { return kind === '2d' ? {} : null } }
let made, n = 0
async function bundle() {
  const file = path.join(ROOT, '.cache', 'tests', `strict-${process.pid}.mjs`), all = ['gpu/gpu', 'gpu/shader', 'gpu/work', 'gpu/card', 'render/pipeline', 'render/passes', 'render/spent', 'render/surroundings', 'core/errors', 'char/creature-body', 'char/creature-grow', 'char/creature-kinds', 'char/creature-mesh'].map((f) => `export * from './engine/${f}'`).concat(['render/late', 'render/crease', 'render/sculpt', 'core/aside', 'core/pictures'].map((f) => `export * as ${path.basename(f)} from './engine/${f}'`)).join('\n')
  process.on('exit', () => fs.rmSync(file, { force: true })); await build({ stdin: { contents: `export * as THREE from 'three'\n${all}`, resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', outfile: file, loader: { '.wasm': 'binary' }, logLevel: 'error' })
  const G = globalThis; Object.assign(G, { window: G, HTMLCanvasElement: Canvas, HTMLElement: Canvas, ImageBitmap: class {}, addEventListener() {}, location: { search: '' }, document: { documentElement: {}, createElement: () => new Canvas() } })
  G.GPUBufferUsage = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 }; G.GPUTextureUsage = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 }; G.GPUShaderStage = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }; G.GPUMapMode = { READ: 1 }
  console.warn = console.error = () => {} // the renderer says there what it reports, and the tests ask for that
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'tools', 'blind.js'), 'utf8')); return pathToFileURL(file).href
}
/**
 * A new card and a renderer with a scene and a camera: { THREE, gpu, P (its Pipeline), scene, mesh(geometry, material), draw(times), said(), lose() } and all that these files export.
 * patient: false does not wait for shaders, as for a player. Everything else says what kind of card it is: lacks, slow, loses. said() gives what was reported since the last time, wrong shaders included.
 */
export async function strict({ quality = 'high', patient = true, ...card } = {}) {
  globalThis.__GECO_TOOL = { hold: patient, ...card }; const M = await import(`${await (made ??= bundle())}?${++n}`), { THREE, Gpu, Pipeline, QUALITIES, openCard, reopen, reports } = M, gpu = new Gpu(await openCard(async () => new Uint8Array())), P = new Pipeline(gpu); gpu.patient = patient; P.quality = QUALITIES[quality]; P.across = 320
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100); camera.position.set(0, 1, 6); camera.lookAt(0, 0, 0); let told = 0
  return { ...M, gpu, P, scene, camera, mesh: (geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial()) => { const m = new THREE.Mesh(geometry, material); scene.add(m); return m },
    draw: (times = 1) => { for (let i = 0; i < times; i++) { P.now += 1 / 60; P.render(scene, { camera, x: 0, y: 0, w: 320, h: 180 }, 1 / 60, 1) } },
    said: async () => { await new Promise((r) => setTimeout(r, 5)); const out = reports.slice(told).map((r) => r.text); told = reports.length; for (const code of __blind.shaders()) { const bad = await mistake(code); if (bad) out.push(`line ${bad.line}: ${bad.why}\n${bad.text}`) } return out },
    lose: async () => { __blind.lose(); P.rest(); await reopen(); gpu.start(); gpu.pictures.repaint() } }
}
