// Drawing with the processor, on machines without a graphics card. Every Chromium brings SwiftShader along for it, which translates all shaders anew at every start: for a large scene that is half a minute of
// work, again for every check, picture and test. Two others are quicker where a machine has them. WebGPU takes no driver but the one that lies beside the program, so for each the browser gets a folder of its
// own, made of links, with that driver in the place of SwiftShader:
// - Mesa's lavapipe keeps what it has translated, for all games of this machine: from the second start on a fifth of the work. It comes with the Linux package mesa-vulkan-drivers, and needs a C compiler once.
// - A faster SwiftShader, as Claude Code's cloud machines have it: the same pictures to the bit for a tenth of the time.
// GECO_LAVAPIPE and GECO_SWIFTSHADER name their libraries, or are 'off'.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from './build.mjs'

const NAME = 'libvk_swiftshader.so', SHIM = path.join(import.meta.dirname, 'lavapipe.c'), short = (x) => createHash('sha1').update(x).digest('hex').slice(0, 8), info = () => { try { return fs.readFileSync('/proc/cpuinfo', 'utf8') } catch { return '' } }
const MESA = ['/opt/lavapipe', '/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64', '/usr/lib'].map((d) => path.join(d, 'libvulkan_lvp.so'))
/** One more name for a large file; a copy where that is not allowed, as for the browser that the system has installed, or not possible, from one disk to another. */
const twin = (from, at) => { try { fs.linkSync(from, at) } catch { fs.copyFileSync(from, at, fs.constants.COPYFILE_FICLONE) } }
/** The browser in a folder of its own, where put(folder) lays the driver. The program looks for its driver where it really lies itself, so that one file is no symbolic link. Undefined if it cannot be done here. */
function folder(exe, name, put) {
  const dir = path.dirname(exe), to = path.join(ROOT, '.cache', name), made = path.join(to, path.basename(exe)); if (fs.existsSync(made)) return made; if (!fs.existsSync(path.join(dir, NAME))) return
  const half = `${to}.${process.pid}`; try {
    const all = fs.readdirSync(dir), whole = (f) => { const x = fs.lstatSync(path.join(dir, f)); return x.isFile() && x.size > 5e7 }; if (!all.some(whole)) return // the program itself lies elsewhere
    fs.mkdirSync(half, { recursive: true }); for (const f of all) {
      const from = path.join(dir, f), at = path.join(half, f), x = fs.statSync(from); if (f === NAME || f === 'vk_swiftshader_icd.json') continue; if (!whole(f) && !(x.isFile() && x.mode & 0o111 && x.size < 1e6 && !/\.\w+$/.test(f))) { fs.symlinkSync(fs.realpathSync(from), at); continue }
      const script = x.size < 1e6 && fs.readFileSync(from, 'latin1'); if (script && script.startsWith('#!')) fs.writeFileSync(at, script.replaceAll(dir, to), { encoding: 'latin1', mode: 0o755 }); else twin(from, at) // what starts the program may be a script that names its folder
    }
    put(half, (lib) => fs.writeFileSync(path.join(half, 'vk_swiftshader_icd.json'), JSON.stringify({ file_format_version: '1.0.0', ICD: { library_path: lib, api_version: '1.0.5' } }))); fs.renameSync(half, to); return made
  } catch { fs.rmSync(half, { recursive: true, force: true }); return fs.existsSync(made) ? made : undefined }
}
/** The faster SwiftShader of this machine, if there is one. */
function swift() {
  const kind = process.env.CHROMIUM_WEBGL_RENDERER, own = process.env.GECO_SWIFTSHADER, lib = own ?? (/^swiftshader-[\w-]+$/.test(kind) ? `/opt/${kind}/${NAME}` : ''); if (!lib || lib === 'off' || !fs.existsSync(lib)) return
  const has = ` ${/^flags\s*:(.*)$/m.exec(info())?.[1] ?? ''} `; return own || ['avx2', 'bmi2', 'f16c', 'movbe', 'abm'].every((x) => has.includes(` ${x} `)) ? lib : undefined // it is made for processors of the last ten years
}
/** Mesa's driver on this machine, or nothing. */
export const mesa = () => { const own = process.env.GECO_LAVAPIPE, f = own ?? MESA.find((f) => fs.existsSync(f)); return process.platform === 'linux' && f && f !== 'off' && fs.existsSync(f) ? f : '' }
/** Ways to start this browser so that the processor draws, the quickest first: the program, what its environment needs, whether it keeps what it has translated, and whether its pictures have to be laid onto the page by hand (flat.js). */
export function drivers(given) {
  if (process.platform !== 'linux') return [{ exe: given }]; let exe = given; try { exe = fs.realpathSync(given) /* what the system installs is mostly a link to a script, and the driver lies beside that */ } catch { /* it says so itself */ }
  const out = [], usual = path.join(path.dirname(exe), NAME)
  let own = ''; try { own = fs.readdirSync(path.dirname(exe)).map((f) => fs.statSync(path.join(path.dirname(exe), f))).filter((x) => x.isFile()).sort((a, b) => b.size - a.size).slice(0, 1).map((x) => `${x.size} ${x.mtimeMs}`)[0] } catch { /* it says so itself */ }
  const kind = `browser-${path.basename(path.dirname(path.dirname(exe)))}-`, version = kind + short(own) /* the system may bring a newer one at any time */, all = path.join(ROOT, '.cache'); try { for (const f of fs.readdirSync(all)) if (f.startsWith(kind) && !f.startsWith(version)) fs.rmSync(path.join(all, f), { recursive: true, force: true }) /* of an older one */ } catch { /* none yet */ }
  const fast = swift(), lib = mesa(), cc = lib && ['cc', 'gcc', 'clang'].find((c) => { try { execFileSync(c, ['--version'], { stdio: 'ignore' }); return true } catch { return false } })
  if (cc) {
    const made = folder(exe, `${version}-${short(lib + fs.readFileSync(SHIM, 'utf8'))}`, (dir, webgl) => { execFileSync(cc, ['-shared', '-fPIC', '-O2', `-DLAVAPIPE="${lib}"`, '-o', path.join(dir, NAME), SHIM, '-ldl'], { stdio: 'ignore' }); webgl(fast ?? usual) })
    // What was translated holds for one kind of processor, and a disk can move to another machine.
    const cpu = ['cpu family', 'model', 'stepping'].map((k) => new RegExp(`^${k}\\s*: (\\d+)`, 'm').exec(info())?.[1]).join('-'), kept = path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache'), 'geco-shaders', cpu)
    if (made) try { fs.mkdirSync(kept, { recursive: true }); out.push({ exe: made, flat: true, keeps: true, env: { MESA_SHADER_CACHE_DIR: kept, MESA_SHADER_CACHE_MAX_SIZE: '1G', LP_NUM_THREADS: String(Math.max(1, Math.min(4, os.availableParallelism() >> 1))), GALLIVM_PERF: 'no_aos_sampling,no_lod_ellipse' /* pictures are filtered as exactly as elsewhere */ } }) } catch { /* nowhere to keep them */ }
  }
  if (fast) { const made = folder(exe, `${version}-${short(fast)}`, (dir, webgl) => { fs.symlinkSync(fast, path.join(dir, NAME)); webgl(fast) }); if (made) out.push({ exe: made }) }
  return [...out, { exe }]
}
/** Runs in a page: does this driver draw and count as it should? */
export const proof = async () => {
  const a = await navigator.gpu?.requestAdapter(); if (!a) return false; const d = await a.requestDevice(), N = 16, code = `@group(0) @binding(0) var<storage, read_write> o: array<u32>;
@compute @workgroup_size(4) fn count(@builtin(global_invocation_id) i: vec3u) { o[i.x] = i.x * 7u + u32(round(sqrt(f32(i.x * i.x)))); }
@vertex fn at(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.5, 1.0); }
@fragment fn paint(@builtin(position) p: vec4f) -> @location(0) vec4f { return vec4f(p.xy / 16.0, 0.2, 1.0); }`, module = d.createShaderModule({ code })
  const sum = d.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'count' } }), draw = d.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'at' }, fragment: { module, entryPoint: 'paint', targets: [{ format: 'rgba8unorm' }] } })
  const list = d.createBuffer({ size: N * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), tex = d.createTexture({ size: [N, N], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), back = d.createBuffer({ size: 256 * N + 256, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = d.createCommandEncoder()
  const c = e.beginComputePass(); c.setPipeline(sum); c.setBindGroup(0, d.createBindGroup({ layout: sum.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: list } }] })); c.dispatchWorkgroups(N / 4); c.end()
  const r = e.beginRenderPass({ colorAttachments: [{ view: tex.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }); r.setPipeline(draw); r.draw(3); r.end(); e.copyBufferToBuffer(list, 0, back, 256 * N, N * 4); e.copyTextureToBuffer({ texture: tex }, { buffer: back, bytesPerRow: 256 }, [N, N]); d.queue.submit([e.finish()])
  await back.mapAsync(GPUMapMode.READ); const all = new Uint8Array(back.getMappedRange()), n = new Uint32Array(all.buffer, 256 * N, N), near = (x, y) => Math.abs(x - y) < 2; let right = n.every((v, i) => v === i * 8)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * 256 + x * 4; right &&= near(all[i], (x + 0.5) / N * 255) && near(all[i + 1], (y + 0.5) / N * 255) && near(all[i + 2], 51) && all[i + 3] === 255 } d.destroy(); return right
}
/** What would make games start sooner here, for a machine that has no driver that keeps its shaders. */
export const advice = () => process.platform === 'linux' && process.env.GECO_LAVAPIPE !== 'off' ? `Games would start in a fifth of the time with a driver that keeps its shaders. On Ubuntu or Debian: sudo apt-get install mesa-vulkan-drivers gcc` : ''
